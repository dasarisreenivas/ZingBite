import { describe, expect, test } from 'vitest';
import {
  normalizeMobile,
  normalizeGstin,
  validateCareerApplication,
  validatePartnerApplication,
  validateRiderApplication
} from './applicationValidation';

describe('application validation', () => {
  test('normalizes typed identifiers', () => {
    expect(normalizeMobile('98765 43210 ext')).toBe('9876543210');
    expect(normalizeGstin('29abcde1234f1z5')).toBe('29ABCDE1234F1Z5');
  });

  test('rejects invalid mobile numbers across application forms', () => {
    expect(validateCareerApplication({ name: 'Asha', email: 'asha@example.com', phone: '12345' })).toMatch(/10 digits/);
    expect(validateCareerApplication({ name: 'Asha', email: 'asha@example.com', phone: '1234567890' })).toMatch(/Upload/);
    expect(validateRiderApplication({ name: 'Asha', city: 'Bengaluru', vehicle: 'bike', phone: '1234567890' })).toBe('');
  });

  test('accepts only real resume document files', () => {
    expect(validateCareerApplication({
      name: 'Asha',
      email: 'asha@example.com',
      phone: '1234567890',
      resumeFile: new File(['resume'], 'resume.pdf', { type: 'application/pdf' })
    })).toBe('');

    expect(validateCareerApplication({
      name: 'Asha',
      email: 'asha@example.com',
      phone: '1234567890',
      resumeFile: new File(['resume'], 'resume.png', { type: 'image/png' })
    })).toMatch(/Upload/);
  });

  test('validates restaurant onboarding identifiers', () => {
    expect(validatePartnerApplication({
      restName: 'Cafe Nova',
      owner: 'Nila Rao',
      email: 'nila@example.com',
      phone: '9876543210',
      city: 'Bengaluru',
      cuisine: 'Indian',
      address: 'MG Road',
      licenseNo: '12345678901234',
      aadhaarNo: '123456789012',
      gstNo: '29ABCDE1234F1Z5'
    })).toBe('');
  });
});
