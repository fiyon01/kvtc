import test from 'node:test';
import assert from 'node:assert/strict';
import { findCourseByName, normalizeCourseName } from '../src/lib/courseRequirements.mjs';

const courses = [
  { name: 'Food & Beverage Production & Service Artisan', slug: 'food-and-beverage-production', requirements: ['Kitchen cloth'] },
  { name: 'Hair Dressing and Beauty Therapy', slug: 'hair-dressing-and-beauty-therapy', requirements: ['Combs'] },
];

test('matches a selected course by its exact displayed name despite punctuation differences', () => {
  assert.equal(
    findCourseByName(courses, 'Food and Beverage Production and Service Artisan')?.slug,
    'food-and-beverage-production',
  );
});

test('matches a selected course by its slug', () => {
  assert.equal(findCourseByName(courses, 'hair-dressing-and-beauty-therapy')?.name, 'Hair Dressing and Beauty Therapy');
});

test('does not substitute another course when the selected course is unknown', () => {
  assert.equal(findCourseByName(courses, 'Electrical Engineering') , null);
});

test('normalizes whitespace and case for reliable course matching', () => {
  assert.equal(normalizeCourseName('  HAIR   Dressing & Beauty Therapy '), 'hair dressing and beauty therapy');
});
