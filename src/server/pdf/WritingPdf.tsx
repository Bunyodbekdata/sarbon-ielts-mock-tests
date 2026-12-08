import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  renderToBuffer,
} from "@react-pdf/renderer";
import { ensurePdfFonts } from "./fonts";

export interface WritingPdfTaskData {
  taskNumber: number;
  title: string;
  prompt: string;
  responseText: string;
  wordCount: number;
  minWords: number;
}

export interface WritingPdfData {
  studentId: string;
  studentName: string;
  groupName: string;
  teacherNames: string;
  examTitle: string;
  submittedAtFormatted: string;
  tasks: WritingPdfTaskData[];
}

const styles = StyleSheet.create({
  page: {
    fontFamily: "SarbonSans",
    fontSize: 10,
    color: "#1F2A26",
    padding: 36,
    backgroundColor: "#FFFFFF",
  },
  header: {
    backgroundColor: "#0C3F30",
    padding: 16,
    borderRadius: 6,
    marginBottom: 16,
  },
  brandTitle: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#FFFFFF",
    letterSpacing: 1,
  },
  brandSub: {
    fontSize: 9,
    color: "#C8A64B",
    marginTop: 2,
    letterSpacing: 0.6,
  },
  metaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderWidth: 1,
    borderColor: "#E4E2DA",
    borderRadius: 6,
    padding: 12,
    marginBottom: 16,
    backgroundColor: "#F5F4EF",
  },
  metaItem: {
    width: "50%",
    marginBottom: 6,
    paddingRight: 8,
  },
  metaLabel: {
    fontSize: 8,
    color: "#6B7570",
    textTransform: "uppercase",
  },
  metaValue: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#1F2A26",
    marginTop: 1,
  },
  taskBox: {
    marginBottom: 18,
    borderWidth: 1,
    borderColor: "#E4E2DA",
    borderRadius: 6,
    padding: 14,
  },
  taskHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#E4E2DA",
    paddingBottom: 6,
    marginBottom: 8,
  },
  taskTitle: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#0C3F30",
  },
  wordCountBadge: {
    fontSize: 9,
    fontWeight: "bold",
    color: "#0C3F30",
    backgroundColor: "#DCEAE0",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  promptBox: {
    backgroundColor: "#F5F4EF",
    padding: 10,
    borderRadius: 4,
    marginBottom: 10,
  },
  promptLabel: {
    fontSize: 8,
    fontWeight: "bold",
    color: "#6B7570",
    marginBottom: 3,
  },
  promptText: {
    fontSize: 9.5,
    lineHeight: 1.4,
    color: "#1F2A26",
  },
  responseLabel: {
    fontSize: 8,
    fontWeight: "bold",
    color: "#6B7570",
    marginBottom: 4,
  },
  responseText: {
    fontSize: 10,
    lineHeight: 1.55,
    color: "#1F2A26",
  },
  footer: {
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#E4E2DA",
    paddingTop: 8,
    fontSize: 8,
    color: "#6B7570",
    textAlign: "center",
  },
});

export async function generateWritingPdfBuffer(
  data: WritingPdfData
): Promise<Buffer> {
  ensurePdfFonts();

  const doc = (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.brandTitle}>
            IELTS MOCK TESTS — WRITING SUBMISSION
          </Text>
          <Text style={styles.brandSub}>BY SARBON LEARNING CENTER</Text>
        </View>

        <View style={styles.metaGrid}>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Student Name</Text>
            <Text style={styles.metaValue}>{data.studentName}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Student ID</Text>
            <Text style={styles.metaValue}>{data.studentId}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Group</Text>
            <Text style={styles.metaValue}>{data.groupName || "—"}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Teacher</Text>
            <Text style={styles.metaValue}>{data.teacherNames || "—"}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Examination</Text>
            <Text style={styles.metaValue}>{data.examTitle}</Text>
          </View>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>Submitted At (Tashkent)</Text>
            <Text style={styles.metaValue}>{data.submittedAtFormatted}</Text>
          </View>
        </View>

        {data.tasks.map((task) => (
          <View key={task.taskNumber} style={styles.taskBox} wrap>
            <View style={styles.taskHeader}>
              <Text style={styles.taskTitle}>{task.title}</Text>
              <Text style={styles.wordCountBadge}>
                {task.wordCount} words (min {task.minWords})
              </Text>
            </View>
            <View style={styles.promptBox}>
              <Text style={styles.promptLabel}>TASK PROMPT</Text>
              <Text style={styles.promptText}>{task.prompt}</Text>
            </View>
            <Text style={styles.responseLabel}>STUDENT RESPONSE</Text>
            <Text style={styles.responseText}>
              {task.responseText.trim() || "(No response submitted)"}
            </Text>
          </View>
        ))}

        <Text style={styles.footer}>
          Sarbon Learning Center • Exclusive IELTS Mock Testing Platform
        </Text>
      </Page>
    </Document>
  );

  return Buffer.from(await renderToBuffer(doc));
}
