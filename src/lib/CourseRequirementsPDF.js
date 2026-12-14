import React from 'react';
import { Document, Page, Text, View, Image, StyleSheet } from '@react-pdf/renderer';
import PdfLetterhead from './PdfLetterhead';

const NAVY = '#173B57';
const GREEN = '#167653';
const MUTED = '#647681';

const styles = StyleSheet.create({
  page: {
    position: 'relative',
    backgroundColor: '#FFFFFF',
    color: '#24343D',
    fontFamily: 'Times-Roman',
    fontSize: 10,
    paddingTop: 116,
    paddingBottom: 54,
    paddingHorizontal: 44,
  },
  header: { position: 'absolute', top: 0, left: 0, right: 0 },
  watermark: {
    position: 'absolute',
    top: 235,
    left: 150,
    width: 300,
    height: 300,
    objectFit: 'contain',
    opacity: 0.055,
  },
  mast: {
    backgroundColor: NAVY,
    borderBottomWidth: 4,
    borderBottomColor: GREEN,
    borderRadius: 4,
    paddingVertical: 14,
    paddingHorizontal: 18,
    marginBottom: 15,
  },
  overline: {
    color: '#C7E2D8',
    fontFamily: 'Times-Bold',
    fontSize: 8,
    textAlign: 'center',
    letterSpacing: 1.5,
    marginBottom: 5,
  },
  title: {
    color: '#FFFFFF',
    fontFamily: 'Times-Bold',
    fontSize: 17,
    textAlign: 'center',
    letterSpacing: 0.8,
  },
  subtitle: {
    color: '#E5EDF1',
    fontSize: 8.5,
    textAlign: 'center',
    marginTop: 5,
  },
  identity: {
    borderWidth: 1,
    borderColor: '#D9E3E8',
    backgroundColor: '#F8FAFB',
    borderRadius: 4,
    padding: 11,
    marginBottom: 13,
  },
  identityRow: { flexDirection: 'row', marginBottom: 7 },
  identityLast: { flexDirection: 'row' },
  identityLabel: {
    width: 92,
    color: MUTED,
    fontFamily: 'Times-Bold',
    fontSize: 8,
    letterSpacing: 0.35,
  },
  identityValue: { flex: 1, color: NAVY, fontSize: 9.5 },
  sectionTitle: {
    color: NAVY,
    fontFamily: 'Times-Bold',
    fontSize: 10,
    letterSpacing: 0.6,
    paddingBottom: 6,
    borderBottomWidth: 1.5,
    borderBottomColor: GREEN,
    marginBottom: 7,
  },
  sectionIntro: {
    color: '#52616A',
    fontSize: 8.7,
    lineHeight: 1.45,
    marginBottom: 5,
  },
  generalSection: { marginBottom: 13 },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 7,
    borderBottomWidth: 0.6,
    borderBottomColor: '#E5EAED',
  },
  check: {
    width: 11,
    height: 11,
    borderWidth: 1,
    borderColor: '#82919A',
    borderRadius: 2,
    marginRight: 10,
    marginTop: 1,
  },
  itemText: { flex: 1, fontSize: 9.2, lineHeight: 1.4, color: '#263740' },
  empty: {
    borderWidth: 1,
    borderColor: '#E7D9B6',
    backgroundColor: '#FFFBF2',
    borderRadius: 4,
    padding: 12,
    fontSize: 9,
    lineHeight: 1.5,
    color: '#715C31',
  },
  reminder: {
    marginTop: 15,
    padding: 11,
    backgroundColor: '#F0F7F3',
    borderLeftWidth: 3,
    borderLeftColor: GREEN,
  },
  reminderTitle: { color: GREEN, fontFamily: 'Times-Bold', fontSize: 8.5, marginBottom: 4 },
  reminderText: { color: '#45564D', fontSize: 8.5, lineHeight: 1.5 },
  footer: {
    position: 'absolute',
    left: 44,
    right: 44,
    bottom: 22,
    borderTopWidth: 1.2,
    borderTopColor: GREEN,
    paddingTop: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footerText: { color: MUTED, fontSize: 7.5 },
});

export function CourseRequirementsPDF({
  studentName,
  course,
  requestedCourse,
  kvtcLogoUrl,
  cgokLogoUrl,
}) {
  const requirements = Array.isArray(course?.requirements)
    ? course.requirements.filter((item) => typeof item === 'string' && item.trim())
    : [];
  const courseName = course?.name || requestedCourse || 'Selected programme';
  const examBody = course?.cert || 'As advised by the department';
  const isFullProgramme = ['knec', 'nita'].includes(String(course?.type || '').toLowerCase());
  const isShortCourse = String(course?.type || '').toLowerCase() === 'short';
  const generalRequirements = isFullProgramme
    ? [
      'KCSE certificate (any grade)',
      'National ID or Birth Certificate',
      'Two passport-size photographs',
    ]
    : isShortCourse
      ? [
        'National ID',
        'Two passport-size photographs',
      ]
      : [];
  const issueDate = new Date().toLocaleDateString('en-KE', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'Africa/Nairobi',
  });

  return (
    <Document
      title={`Course Requirements - ${courseName}`}
      author="Kinoo Vocational Training Centre"
      subject="General admission and programme-specific student requirements"
    >
      <Page size="A4" style={styles.page} wrap>
        <View fixed style={styles.header}>
          <PdfLetterhead kvtcLogoUrl={kvtcLogoUrl} cgokLogoUrl={cgokLogoUrl} />
        </View>
        {kvtcLogoUrl ? <Image src={kvtcLogoUrl} style={styles.watermark} fixed /> : null}

        <View style={styles.mast}>
          <Text style={styles.overline}>STUDENT ADMISSIONS • OFFICIAL DOCUMENT</Text>
          <Text style={styles.title}>COURSE REQUIREMENTS</Text>
          <Text style={styles.subtitle}>Your admission and programme preparation checklist</Text>
        </View>

        <View style={styles.identity}>
          <View style={styles.identityRow}>
            <Text style={styles.identityLabel}>STUDENT NAME</Text>
            <Text style={styles.identityValue}>{studentName || 'Applicant'}</Text>
          </View>
          <View style={styles.identityRow}>
            <Text style={styles.identityLabel}>COURSE</Text>
            <Text style={styles.identityValue}>{courseName}</Text>
          </View>
          <View style={styles.identityRow}>
            <Text style={styles.identityLabel}>EXAM BODY</Text>
            <Text style={styles.identityValue}>{examBody}</Text>
          </View>
          <View style={styles.identityLast}>
            <Text style={styles.identityLabel}>DATE ISSUED</Text>
            <Text style={styles.identityValue}>{issueDate}</Text>
          </View>
        </View>

        <View style={styles.generalSection}>
          <Text style={styles.sectionTitle}>GENERAL ADMISSION REQUIREMENTS</Text>
          <Text style={styles.sectionIntro}>
            Please prepare the following documents for admission. These requirements depend on the
            type of programme you have selected.
          </Text>
          {generalRequirements.length ? generalRequirements.map((item, index) => (
            <View style={styles.item} key={`general-${index}`} wrap={false}>
              <View style={styles.check} />
              <Text style={styles.itemText}>{item}</Text>
            </View>
          )) : (
            <Text style={styles.empty}>
              The admission document checklist for this programme has not been confirmed.
              Please contact the Admissions Office before reporting.
            </Text>
          )}
        </View>

        <Text style={styles.sectionTitle}>COURSE-SPECIFIC TOOLS, MATERIALS &amp; EQUIPMENT</Text>
        <Text style={styles.sectionIntro}>
          The following items are specific to your selected course. Please prepare them before
          reporting and tick each item once you have obtained it.
        </Text>

        {requirements.length ? requirements.map((item, index) => (
          <View style={styles.item} key={`course-${index}`} wrap={false}>
            <View style={styles.check} />
            <Text style={styles.itemText}>{item}</Text>
          </View>
        )) : (
          <Text style={styles.empty}>
            A course-specific requirements list has not yet been published for this programme.
            Please contact the Admissions Office for the current approved list before purchasing
            any tools or materials.
          </Text>
        )}

        <View style={styles.reminder} wrap={false}>
          <Text style={styles.reminderTitle}>IMPORTANT STUDENT NOTE</Text>
          <Text style={styles.reminderText}>
            This checklist relates only to the course named above. If you need clarification on
            an item, quantity, approved specification or where to obtain it, confirm with the
            relevant department before making a purchase.
          </Text>
        </View>

        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>Kinoo Vocational Training Centre • Student Requirements</Text>
          <Text style={styles.footerText}>P.O. Box 351-00902, Kikuyu • 0113582008</Text>
        </View>
      </Page>
    </Document>
  );
}
