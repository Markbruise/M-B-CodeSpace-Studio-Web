export const AI_GENERATED_MAX_FILES = 100;
export const AI_GENERATED_MAX_TOTAL_BYTES = 1_048_576;
const MAX_PATH_LENGTH = 500;

function validateGeneratedPath(path: string): void {
  if (
    !path.trim() ||
    path.length > MAX_PATH_LENGTH ||
    path.startsWith('/') ||
    path.includes('\\') ||
    [...path].some((ch) => ch.charCodeAt(0) < 32)
  ) {
    throw new Error('Generated project paths must be safe, visible, and project-relative.');
  }
  const segments = path.split('/');
  if (
    segments.some(
      (seg) =>
        !seg || seg === '.' || seg === '..' || seg.startsWith('.') || seg === '.git' || seg === '.recovery',
    )
  ) {
    throw new Error('Generated project paths must be safe, visible, and project-relative.');
  }
}

export function parseAiGeneratedProject(response: string): Record<string, string> {
  let json: unknown;
  try {
    json = JSON.parse(response);
  } catch {
    throw new Error('The AI response is not a project-files JSON object.');
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    throw new Error('The AI response is not a project-files JSON object.');
  }
  const array = (json as { files?: unknown }).files;
  if (!Array.isArray(array)) {
    throw new Error('The AI project response must contain a files array.');
  }
  if (array.length < 1 || array.length > AI_GENERATED_MAX_FILES) {
    throw new Error(`The generated project must contain between 1 and ${AI_GENERATED_MAX_FILES} files.`);
  }

  const encoder = new TextEncoder();
  const files: Record<string, string> = {};
  let totalBytes = 0;

  for (const item of array) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('Generated project file entries must be objects.');
    }
    const { path, content } = item as { path?: unknown; content?: unknown };
    if (typeof path !== 'string') {
      throw new Error('Generated project file entries require a string path.');
    }
    if (typeof content !== 'string') {
      throw new Error('Generated project file entries require string content.');
    }
    validateGeneratedPath(path);
    if (Object.prototype.hasOwnProperty.call(files, path)) {
      throw new Error('The AI response contains a duplicate project file path.');
    }
    totalBytes += encoder.encode(content).byteLength;
    if (totalBytes > AI_GENERATED_MAX_TOTAL_BYTES) {
      throw new Error('Generated project files exceed the 1 MiB size limit.');
    }
    files[path] = content;
  }

  const paths = Object.keys(files);
  for (const p of paths) {
    if (paths.some((other) => other !== p && other.startsWith(`${p}/`))) {
      throw new Error('Generated project files contain conflicting file and folder paths.');
    }
  }

  return files;
}
