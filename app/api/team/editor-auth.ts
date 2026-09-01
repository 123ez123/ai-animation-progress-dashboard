const editorPasswordHash = "a719654a17fde0f5c8f8f4f7da3dd9b5351df3f26d7b4bca99413012fc503b82";

async function hash(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function isTeamEditor(request: Request) {
  const password = request.headers.get("x-team-editor-password");
  return Boolean(password) && (await hash(password)) === editorPasswordHash;
}

export async function isCorrectEditorPassword(password: string) {
  return (await hash(password)) === editorPasswordHash;
}
