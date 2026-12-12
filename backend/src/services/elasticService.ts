import { esClient, EMAILS_INDEX } from "../config/elasticsearch";
import { prisma } from "../config/prisma";

export interface EmailSearchDoc {
  id: string;
  userId: string;
  senderId: string;
  senderName: string;
  senderEmail: string;
  recipientEmail: string;
  subject: string;
  body: string;
  status: string;
  scheduledAt: string;
  sentAt: string | null;
  etherealUrl: string | null;
  errorMessage: string | null;
}

export async function ensureEmailsIndex(): Promise<void> {
  const exists = await esClient.indices.exists({ index: EMAILS_INDEX });
  if (exists) {
    console.log(`[Elasticsearch] Index "${EMAILS_INDEX}" is ready.`);
    return;
  }

  await esClient.indices.create({
    index: EMAILS_INDEX,
    mappings: {
      properties: {
        id: { type: "keyword" },
        userId: { type: "keyword" },
        senderId: { type: "keyword" },
        senderName: { type: "text" },
        senderEmail: {
          type: "text",
          fields: { keyword: { type: "keyword" } },
        },
        recipientEmail: {
          type: "text",
          fields: { keyword: { type: "keyword" } },
        },
        subject: { type: "text" },
        body: { type: "text" },
        status: { type: "keyword" },
        scheduledAt: { type: "date" },
        sentAt: { type: "date" },
        etherealUrl: { type: "keyword" },
        errorMessage: { type: "text" },
      },
    },
  });

  console.log(`[Elasticsearch] Created index "${EMAILS_INDEX}".`);
}

export async function bulkIndexEmails(docs: EmailSearchDoc[]): Promise<void> {
  if (docs.length === 0) return;

  const operations = docs.flatMap((doc) => [
    { index: { _index: EMAILS_INDEX, _id: doc.id } },
    doc,
  ]);

  const result = await esClient.bulk({
    refresh: true,
    operations,
  });

  if (result.errors) {
    console.error("[Elasticsearch] Bulk indexing had partial errors.");
  }
}

export async function updateEmailInElastic(
  id: string,
  partialDoc: Partial<EmailSearchDoc>
): Promise<void> {
  try {
    await esClient.update({
      index: EMAILS_INDEX,
      id,
      doc: partialDoc,
      refresh: true,
    });
  } catch (err) {
    console.warn(
      `[Elasticsearch] Failed to update doc ${id}:`,
      err instanceof Error ? err.message : err
    );
  }
}

export async function backfillEmailsToElastic(): Promise<void> {
  const existing = await prisma.emailJob.findMany({
    include: { sender: { select: { name: true, email: true } } },
  });

  if (existing.length === 0) return;

  const docs: EmailSearchDoc[] = existing.map((job) => ({
    id: job.id,
    userId: job.userId,
    senderId: job.senderId,
    senderName: job.sender.name,
    senderEmail: job.sender.email,
    recipientEmail: job.recipientEmail,
    subject: job.subject,
    body: job.body,
    status: job.status,
    scheduledAt: job.scheduledAt.toISOString(),
    sentAt: job.sentAt ? job.sentAt.toISOString() : null,
    etherealUrl: job.etherealUrl,
    errorMessage: job.errorMessage,
  }));

  await bulkIndexEmails(docs);
  console.log(`[Elasticsearch] Synced ${docs.length} existing emails from DB.`);
}

export async function searchEmailsInElastic(params: {
  userId: string;
  statuses: string[];
  query: string;
  page: number;
  limit: number;
  tab: "scheduled" | "sent";
}) {
  const { userId, statuses, query, page, limit, tab } = params;
  const trimmed = query.trim();

  const response = await esClient.search<EmailSearchDoc>({
    index: EMAILS_INDEX,
    from: (page - 1) * limit,
    size: limit,
    query: {
      bool: {
        filter: [
          { term: { userId } },
          { terms: { status: statuses } },
        ],
        must: [
          {
            bool: {
              should: [
                {
                  multi_match: {
                    query: trimmed,
                    fields: [
                      "recipientEmail^3",
                      "subject^2",
                      "body",
                      "senderEmail",
                    ],
                    fuzziness: "AUTO",
                  },
                },
                {
                  wildcard: {
                    "recipientEmail.keyword": {
                      value: `*${trimmed.toLowerCase()}*`,
                      case_insensitive: true,
                    },
                  },
                },
                {
                  query_string: {
                    query: `*${trimmed.replace(/[+\-=&|><!(){}[\]^"~*?:\\/]/g, "\\$&")}*`,
                    fields: ["subject", "body", "recipientEmail"],
                    analyze_wildcard: true,
                  },
                },
              ],
              minimum_should_match: 1,
            },
          },
        ],
      },
    },
    sort:
      tab === "sent"
        ? [{ sentAt: { order: "desc", missing: "_last" } }]
        : [{ scheduledAt: { order: "asc" } }],
  });

  const totalRaw = response.hits.total;
  const total =
    typeof totalRaw === "number" ? totalRaw : totalRaw?.value ?? 0;

  const emails = response.hits.hits
    .map((hit) => hit._source)
    .filter((doc): doc is EmailSearchDoc => Boolean(doc))
    .map((doc) => ({
      id: doc.id,
      recipientEmail: doc.recipientEmail,
      subject: doc.subject,
      body: doc.body,
      status: doc.status,
      scheduledAt: doc.scheduledAt,
      sentAt: doc.sentAt,
      etherealUrl: doc.etherealUrl,
      errorMessage: doc.errorMessage,
      sender: {
        name: doc.senderName,
        email: doc.senderEmail,
      },
    }));

  return { emails, total };
}