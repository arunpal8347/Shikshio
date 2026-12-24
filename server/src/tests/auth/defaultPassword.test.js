import { describe, test, expect } from '@jest/globals';
import {
  generateStudentPassword,
  generateTeacherPassword,
  generateParentPassword,
  normalizeFirstName,
  formatDOB,
} from '../../services/defaultPassword.js';

describe('Default Password Generation', () => {
  describe('normalizeFirstName', () => {
    test('basic name', () => {
      expect(normalizeFirstName('Arun Kumar')).toBe('ARUN');
    });

    test('extra spaces', () => {
      expect(normalizeFirstName('  Arun   Kumar  ')).toBe('ARUN');
    });

    test('lowercase input', () => {
      expect(normalizeFirstName('arun kumar')).toBe('ARUN');
    });

    test('mixed case', () => {
      expect(normalizeFirstName('aRuN Kumar')).toBe('ARUN');
    });

    test('non-letters in first word', () => {
      expect(normalizeFirstName("O'Brien Smith")).toBe('OBRIEN');
    });

    test('single name', () => {
      expect(normalizeFirstName('Suresh')).toBe('SURESH');
    });

    test('empty string', () => {
      expect(normalizeFirstName('')).toBe('');
    });

    test('name with numbers', () => {
      expect(normalizeFirstName('Raj123 Kumar')).toBe('RAJ');
    });
  });

  describe('formatDOB', () => {
    test('standard date', () => {
      expect(formatDOB(new Date(2004, 8, 17))).toBe('17092004'); // Sep = month 8 (0-indexed)
    });

    test('single digit day and month', () => {
      expect(formatDOB(new Date(2010, 0, 5))).toBe('05012010'); // Jan 5
    });

    test('date string', () => {
      expect(formatDOB('2004-09-17')).toBe('17092004');
    });

    test('invalid date throws', () => {
      expect(() => formatDOB('not-a-date')).toThrow('Invalid date');
    });
  });

  describe('generateStudentPassword', () => {
    test('Arun Kumar, DOB 17 Sep 2004', () => {
      expect(generateStudentPassword('Arun Kumar', new Date(2004, 8, 17))).toBe('ARUN17092004');
    });

    test('priya sharma, DOB 1 Jan 2010', () => {
      expect(generateStudentPassword('priya sharma', new Date(2010, 0, 1))).toBe('PRIYA01012010');
    });

    test('extra spaces in name', () => {
      expect(generateStudentPassword('  Ravi   Verma  ', new Date(2005, 5, 15))).toBe('RAVI15062005');
    });
  });

  describe('generateTeacherPassword', () => {
    test('Suresh Kumar, DOB 10 Mar 1980', () => {
      expect(generateTeacherPassword('Suresh Kumar', new Date(1980, 2, 10))).toBe('SURESH10031980');
    });
  });

  describe('generateParentPassword', () => {
    test('parent Suresh Kumar, child Arun', () => {
      expect(generateParentPassword('Suresh Kumar', 'Arun')).toBe('SURESHARUN');
    });

    test('lowercase names', () => {
      expect(generateParentPassword('suresh', 'arun')).toBe('SURESHARUN');
    });

    test('names with extra spaces', () => {
      expect(generateParentPassword('  Suresh  Kumar  ', '  Arun  Singh  ')).toBe('SURESHARUN');
    });
  });
});
