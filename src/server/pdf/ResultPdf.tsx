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

export interface ResultPdfData {
  studentId: string;
  studentName: string;
  groupName: string;
  examTitle: string;
  completedAtFormatted: string;
  listeningBand: string;
  readingBand: string;
  writingBand: string;
  speakingBand: string;
  overallBand: string;
  rawScoreLine?: string | null;
  criteriaBreakdown: Array<{ module: string; name: string; score: number }>;
  feedbackComments: string[];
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
    padding: 18,
    borderRadius: 6,
    marginBottom: 18,
  },
  brandTitle: {
    fontSize: 16,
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
  metaBox: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderWidth: 1,
    borderColor: "#E4E2DA",
    borderRadius: 6,
    padding: 12,
    marginBottom: 18,
    backgroundColor: "#F5F4EF",
  },
  metaCol: { width: "50%", marginBottom: 6 },
  label: { fontSize: 8, color: "#6B7570", textTransform: "uppercase" },
  val: { fontSize: 10, fontWeight: "bold", marginTop: 1 },
  scoresRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 18,
    gap: 8,
  },
  scoreCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E4E2DA",
    borderRadius: 6,
    padding: 10,
    alignItems: "center",
  },
  overallCard: {
    flex: 1.15,
    backgroundColor: "#0C3F30",
    borderRadius: 6,
    padding: 10,
    alignItems: "center",
  },
  scoreLabel: { fontSize: 8, color: "#6B7570", textTransform: "uppercase" },
  scoreNum: { fontSize: 18, fontWeight: "bold", color: "#0C3F30", marginTop: 4 },
  scoreTextSmall: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#8C6D1F",
    marginTop: 7,
    textAlign: "center",
  },
  overallLabel: { fontSize: 8, color: "#C8A64B", textTransform: "uppercase" },
  overallNum: { fontSize: 20, fontWeight: "bold", color: "#FFFFFF", marginTop: 4 },
  overallTextSmall: {
    fontSize: 13,
    fontWeight: "bold",
    color: "#FFFFFF",
    marginTop: 7,
    textAlign: "center",
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: "bold",
    color: "#0C3F30",
    marginBottom: 8,
    marginTop: 6,
  },
  tableRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#E4E2DA",
    paddingVertical: 5,
  },
  feedbackBox: {
    marginTop: 10,
    padding: 12,
    backgroundColor: "#F5F4EF",
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#E4E2DA",
  },
  footer: {
    marginTop: 24,
    borderTopWidth: 1,
    borderTopColor: "#E4E2DA",
    paddingTop: 8,
    fontSize: 8,
    color: "#6B7570",
    textAlign: "center",
  },
});

export async function generateResultPdfBuffer(
  data: ResultPdfData
): Promise<Buffer> {
  ensurePdfFonts();

  const doc = (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.brandTitle}>
            IELTS MOCK TESTS — CANDIDATE REPORT
          </Text>
          <Text style={styles.brandSub}>BY SARBON LEARNING CENTER</Text>
        </View>

        <View style={styles.metaBox}>
          <View style={styles.metaCol}>
            <Text style={styles.label}>Candidate Name</Text>
            <Text style={styles.val}>{data.studentName}</Text>
          </View>
          <View style={styles.metaCol}>
            <Text style={styles.label}>Candidate ID</Text>
            <Text style={styles.val}>{data.studentId}</Text>
          </View>
          <View style={styles.metaCol}>
            <Text style={styles.label}>Group</Text>
            <Text style={styles.val}>{data.groupName || "—"}</Text>
          </View>
          <View style={styles.metaCol}>
            <Text style={styles.label}>Examination</Text>
            <Text style={styles.val}>{data.examTitle}</Text>
          </View>
          <View style={styles.metaCol}>
            <Text style={styles.label}>Date (Tashkent)</Text>
            <Text style={styles.val}>{data.completedAtFormatted}</Text>
          </View>
          {data.rawScoreLine && (
            <View style={styles.metaCol}>
              <Text style={styles.label}>Raw Score</Text>
              <Text style={styles.val}>{data.rawScoreLine}</Text>
            </View>
          )}
        </View>

        <View style={styles.scoresRow}>
          <View style={styles.scoreCard}>
            <Text style={styles.scoreLabel}>Listening</Text>
            <Text style={styles.scoreNum}>{data.listeningBand}</Text>
          </View>
          <View style={styles.scoreCard}>
            <Text style={styles.scoreLabel}>Reading</Text>
            <Text style={styles.scoreNum}>{data.readingBand}</Text>
          </View>
          <View style={styles.scoreCard}>
            <Text style={styles.scoreLabel}>Writing</Text>
            <Text
              style={
                data.writingBand.length > 4
                  ? styles.scoreTextSmall
                  : styles.scoreNum
              }
            >
              {data.writingBand}
            </Text>
          </View>
          <View style={styles.scoreCard}>
            <Text style={styles.scoreLabel}>Speaking</Text>
            <Text
              style={
                data.speakingBand.length > 4
                  ? styles.scoreTextSmall
                  : styles.scoreNum
              }
            >
              {data.speakingBand}
            </Text>
          </View>
          <View style={styles.overallCard}>
            <Text style={styles.overallLabel}>Overall Band</Text>
            <Text
              style={
                data.overallBand.length > 4
                  ? styles.overallTextSmall
                  : styles.overallNum
              }
            >
              {data.overallBand}
            </Text>
          </View>
        </View>

        {data.criteriaBreakdown.length > 0 && (
          <View style={{ marginBottom: 14 }}>
            <Text style={styles.sectionTitle}>Assessment Criteria Breakdown</Text>
            {data.criteriaBreakdown.map((c, idx) => (
              <View key={idx} style={styles.tableRow}>
                <Text>
                  {c.module} — {c.name}
                </Text>
                <Text style={{ fontWeight: "bold" }}>{c.score.toFixed(1)}</Text>
              </View>
            ))}
          </View>
        )}

        {data.feedbackComments.length > 0 && (
          <View style={styles.feedbackBox}>
            <Text style={styles.sectionTitle}>Teacher Feedback</Text>
            {data.feedbackComments.map((fb, idx) => (
              <Text key={idx} style={{ marginBottom: 6, lineHeight: 1.45 }}>
                {fb}
              </Text>
            ))}
          </View>
        )}

        <Text style={styles.footer}>
          Sarbon Learning Center • Mock IELTS Score Report (Not an official IELTS TRF)
        </Text>
      </Page>
    </Document>
  );

  return Buffer.from(await renderToBuffer(doc));
}
