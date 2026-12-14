export function normalizeCourseName(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function findCourseByName(courses, requestedName) {
  const requested = normalizeCourseName(requestedName);
  if (!requested || !Array.isArray(courses)) return null;

  return courses.find((course) => {
    return normalizeCourseName(course?.name) === requested
      || normalizeCourseName(course?.slug) === requested;
  }) || null;
}
