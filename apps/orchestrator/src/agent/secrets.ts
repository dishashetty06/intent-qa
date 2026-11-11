export type Secrets = Readonly<Record<string, string>>

const PLACEHOLDER = /\{\{(\w+)\}\}/g

/** Replaces `{{name}}` placeholders, or explains which secret is unknown. */
export function resolveSecrets(
  value: string,
  secrets: Secrets,
): { ok: true; value: string } | { ok: false; error: string } {
  const unknown = [...value.matchAll(PLACEHOLDER)]
    .map((match) => match[1] ?? '')
    .filter((name) => !(name in secrets))
  if (unknown.length > 0) {
    return {
      ok: false,
      error: `Unknown placeholder {{${unknown.join('}}, {{')}}}`,
    }
  }
  return {
    ok: true,
    value: value.replace(
      PLACEHOLDER,
      (_match, name: string) => secrets[name] ?? '',
    ),
  }
}

/**
 * Replaces every secret value in a text with its placeholder. Page snapshots
 * include the values of inputs, password fields too, so every snapshot passes
 * through here before it reaches the model or the run log.
 */
export function redactSecrets(text: string, secrets: Secrets): string {
  // Longest first, so that a secret inside a longer secret cannot leave a
  // partial value behind.
  const entries = Object.entries(secrets)
    .filter(([, value]) => value !== '')
    .sort(([, a], [, b]) => b.length - a.length)
  return entries.reduce(
    (redacted, [name, value]) => redacted.replaceAll(value, `{{${name}}}`),
    text,
  )
}
