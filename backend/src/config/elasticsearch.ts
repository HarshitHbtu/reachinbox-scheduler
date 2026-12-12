import { Client } from "@elastic/elasticsearch";

export const EMAILS_INDEX = "reachinbox_emails";

export const esClient = new Client({
  node: process.env.ELASTICSEARCH_URL || "http://localhost:9200",
});