export const AGE_RANGES = ['0-3', '4-6', '7-9', '10-12'] as const
export type AgeRange = (typeof AGE_RANGES)[number]

export const PASSWORD_MIN_LENGTH = 8
export const NICKNAME_MAX_LENGTH = 30

export interface SignUpInput {
  email: string
  password: string
}

export interface SignInInput {
  email: string
  password: string
}

export interface ChildProfileInput {
  nickname: string
  ageRange: AgeRange
}

export interface Parent {
  id: string
  language: string
  created_at: string
}

export interface ChildProfile {
  id: string
  parent_id: string
  nickname: string
  age_range: AgeRange
  created_at: string
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateEmail(email: string): string | null {
  const value = email.trim()
  if (!value) return 'Email is required.'
  if (!EMAIL_RE.test(value)) return 'Enter a valid email address.'
  return null
}

export function validatePassword(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH)
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`
  return null
}

export function validateNickname(nickname: string): string | null {
  const value = nickname.trim()
  if (!value) return 'Nickname is required.'
  if (value.length > NICKNAME_MAX_LENGTH)
    return `Nickname must be at most ${NICKNAME_MAX_LENGTH} characters.`
  return null
}

export function isAgeRange(value: string): value is AgeRange {
  return (AGE_RANGES as readonly string[]).includes(value)
}

export function validateSignUp(input: SignUpInput): string | null {
  return validateEmail(input.email) ?? validatePassword(input.password)
}

export function validateSignIn(input: SignInInput): string | null {
  return (
    validateEmail(input.email) ??
    (input.password ? null : 'Password is required.')
  )
}

export function validateChildProfile(input: ChildProfileInput): string | null {
  return (
    validateNickname(input.nickname) ??
    (isAgeRange(input.ageRange) ? null : 'Choose an age range.')
  )
}
