import { describe, expect, it } from 'vitest'
import {
  NICKNAME_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  isAgeRange,
  validateChildProfile,
  validateNickname,
  validatePassword,
  validateSignIn,
  validateSignUp,
} from './types'

describe('password policy', () => {
  it(`accepts exactly ${PASSWORD_MIN_LENGTH} characters`, () => {
    expect(validatePassword('a'.repeat(PASSWORD_MIN_LENGTH))).toBeNull()
  })

  it(`rejects ${PASSWORD_MIN_LENGTH - 1} characters with a message naming the minimum`, () => {
    const err = validatePassword('a'.repeat(PASSWORD_MIN_LENGTH - 1))
    expect(err).toBe(
      `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
    )
  })
})

describe('sign-up validation', () => {
  it('rejects malformed email', () => {
    expect(
      validateSignUp({ email: 'not-an-email', password: 'longenough' }),
    ).toMatch(/valid email/)
  })

  it('rejects weak password even with valid email', () => {
    expect(validateSignUp({ email: 'a@b.co', password: 'short' })).toMatch(
      /8 characters/,
    )
  })
})

describe('sign-in validation', () => {
  it('requires a password but does not enforce length (older accounts)', () => {
    expect(validateSignIn({ email: 'a@b.co', password: '' })).toMatch(
      /Password is required/,
    )
    expect(validateSignIn({ email: 'a@b.co', password: 'x' })).toBeNull()
  })
})

describe('nickname validation', () => {
  it('accepts 1 char and exactly max', () => {
    expect(validateNickname('k')).toBeNull()
    expect(validateNickname('a'.repeat(NICKNAME_MAX_LENGTH))).toBeNull()
  })

  it('rejects empty, whitespace-only, and over-max', () => {
    expect(validateNickname('')).toMatch(/required/)
    expect(validateNickname('   ')).toMatch(/required/)
    expect(validateNickname('a'.repeat(NICKNAME_MAX_LENGTH + 1))).toMatch(
      /at most/,
    )
  })

  it('trims before measuring length', () => {
    expect(
      validateNickname(`  ${'a'.repeat(NICKNAME_MAX_LENGTH)}  `),
    ).toBeNull()
  })
})

describe('age range validation', () => {
  it('accepts only 4-5 and 6-7', () => {
    expect(isAgeRange('4-5')).toBe(true)
    expect(isAgeRange('6-7')).toBe(true)
    expect(isAgeRange('3-4')).toBe(false)
    expect(isAgeRange('')).toBe(false)
  })

  it('rejects a profile with a bad age range', () => {
    const result = validateChildProfile({
      nickname: 'kavi',
      ageRange: '3-4' as never,
    })
    expect(result).toBe('Choose an age range.')
  })

  it('accepts a fully valid profile', () => {
    expect(
      validateChildProfile({ nickname: 'kavi', ageRange: '4-5' }),
    ).toBeNull()
  })
})
