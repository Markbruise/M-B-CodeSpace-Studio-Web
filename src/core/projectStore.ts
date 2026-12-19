import JSZip from 'jszip';
import {
  DEFAULT_PROJECT_NAME,
} from './constants';
import {
  PROJECT_LANGUAGES,
  ProjectTemplate,
  ProjectTemplateRegistry,
} from './projectTemplates';
import { AI_GENERATED_MAX_FILES, AI_GENERATED_MAX_TOTAL_BYTES } from './aiGeneratedProjectParser';

export interface LocalProjectSnapshot {
  projectName: string;
  projectNames: string[];
  files: string[];
  directories: string[];
  openTabs: string[];
  activeFile: string | null;
  activeContents: string | null;
}

export interface ProjectSearchResult {
  path: string;
  lineNumber: number;
  linePreview: string;
}

export interface ProjectSearchSnapshot {
  results: ProjectSearchResult[];
  truncated: boolean;
}

interface StoredProjectData {
  files: Record<string, string>;
  directories: string[];
  recovery: Record<string, string>;
  marker: string;
}

interface WorkspacePrefs {
  activeProject: string;
  seededProjects: Record<string, boolean>;
  tabs: Record<string, string[]>;
  activeFiles: Record<string, string | null>;
  panels: Record<string, boolean>;
  panelSizes: Record<string, number>;
  selections: Record<string, string>;
}

const PROJECTS_KEY = 'mb_codespace_projects_v1';
const PREFS_KEY = 'mb_codespace_workspace_prefs_v1';

export const MAX_ARCHIVE_ENTRIES = 5000;
export const MAX_ARCHIVE_ENTRY_BYTES = 32 * 1024 * 1024;
export const MAX_ARCHIVE_TOTAL_BYTES = 128 * 1024 * 1024;
export const MAX_SEARCH_FILE_BYTES = 1 * 1024 * 1024;
export const MAX_SEARCH_TOTAL_BYTES = 16 * 1024 * 1024;
export const MAX_SEARCH_RESULTS = 100;
export const MAX_SEARCH_PREVIEW_LENGTH = 200;
export const MAX_EDITOR_FILE_BYTES = 4 * 1024 * 1024;

function defaultPrefs(): WorkspacePrefs {
  return {
    activeProject: DEFAULT_PROJECT_NAME,
    seededProjects: {},
    tabs: {},
    activeFiles: {},
    panels: {
      left_expanded: true,
      right_expanded: true,
      bottom_expanded: true,
    },
    panelSizes: {
      left_width: 240,
      right_width: 300,
      bottom_height: 160,
    },
    selections: {
      left_view: 'Explorer',
      right_view: 'Preview',
      bottom_view: 'Terminal',
    },
  };
}

export function formatProjectName(name: string): string {
  return name.replace(/_/g, ' ').replace(/(?<=[a-z0-9])(?=[A-Z])/g, ' ');
}

export function validateProjectName(name: string): void {
  if (
    !name.trim() ||
    name.startsWith('.') ||
    name === '.' ||
    name === '..' ||
    name.includes('/') ||
    name.includes('\\') ||
    [...name].some((ch) => ch.charCodeAt(0) < 32)
  ) {
    throw new Error('Use a project name without folder separators.');
  }
}

export function validateProjectLocation(location: string): void {
  if (!location.trim()) return;
  if (
    location.startsWith('/') ||
    location.includes('\\') ||
    location.split('/').some(
      (seg) =>
        !seg ||
        seg === '.' ||
        seg === '..' ||
        seg.startsWith('.') ||
        [...seg].some((ch) => ch.charCodeAt(0) < 32),
    )
  ) {
    throw new Error("Use a valid folder path inside the app's Projects directory.");
  }
}

export function validateRelativePath(path: string): void {
  if (
    !path.trim() ||
    path.startsWith('/') ||
    path.includes('\\') ||
    [...path].some((ch) => ch.charCodeAt(0) < 32) ||
    path.split('/').some(
      (seg) => !seg || seg === '.' || seg === '..' || seg === '.recovery' || seg === '.git',
    )
  ) {
    throw new Error('Use a valid project-relative path.');
  }
}

function parentDirectoriesOf(path: string): string[] {
  const parts = path.split('/');
  const parents: string[] = [];
  for (let i = 1; i < parts.length; i++) {
    parents.push(parts.slice(0, i).join('/'));
  }
  return parents;
}

function byteSize(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

export class StudioProjectStore {
  public readonly templateRegistry: ProjectTemplateRegistry;

  constructor(templateRegistry: ProjectTemplateRegistry = new ProjectTemplateRegistry()) {
    this.templateRegistry = templateRegistry;
  }

  private readAllProjects(): Record<string, StoredProjectData> {
    try {
      const raw = localStorage.getItem(PROJECTS_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  private writeAllProjects(projects: Record<string, StoredProjectData>): void {
    try {
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
    } catch {
      throw new Error('Could not save project data to browser storage (quota may be exceeded).');
    }
  }

  private readPrefs(): WorkspacePrefs {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return defaultPrefs();
      return { ...defaultPrefs(), ...JSON.parse(raw) };
    } catch {
      return defaultPrefs();
    }
  }

  private writePrefs(prefs: WorkspacePrefs): void {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore non-fatal UI preference errors
    }
  }

  private ensureProject(name: string): StoredProjectData {
    const all = this.readAllProjects();
    if (!all[name]) {
      all[name] = { files: {}, directories: [], recovery: {}, marker: 'starter' };
      this.writeAllProjects(all);
    }
    return all[name];
  }

  private saveProjectData(name: string, data: StoredProjectData): void {
    const all = this.readAllProjects();
    all[name] = data;
    this.writeAllProjects(all);
  }

  initialize(seedNewProject = false): void {
    const prefs = this.readPrefs();
    const active = prefs.activeProject || DEFAULT_PROJECT_NAME;
    const all = this.readAllProjects();
    if (!all[active]) {
      all[active] = { files: {}, directories: [], recovery: {}, marker: 'starter' };
    }
    const project = all[active];
    const shouldSeed = seedNewProject || active === DEFAULT_PROJECT_NAME;
    if (shouldSeed && !prefs.seededProjects[active]) {
      if (project.files['README.md'] === undefined) {
        project.files['README.md'] =
          '# Starter Project\n\nCreate files and edit them in the workspace.\n';
      }
      if (project.files['main.py'] === undefined) {
        project.files['main.py'] =
          'def main():\n    print("Hello from CodeSpace")\n\nmain()\n';
      }
      prefs.seededProjects[active] = true;
      this.writePrefs(prefs);
    }
    this.writeAllProjects(all);
  }

  activeProject(): string {
    return this.readPrefs().activeProject || DEFAULT_PROJECT_NAME;
  }

  projectNames(): string[] {
    const all = this.readAllProjects();
    const names = Object.keys(all).sort();
    return names.length > 0 ? names : [DEFAULT_PROJECT_NAME];
  }

  availableProjectTemplates(): ProjectTemplate[] {
    return this.templateRegistry.all();
  }

  replaceRemoteProjectTemplates(templates: ProjectTemplate[]): void {
    this.templateRegistry.replaceRemoteTemplates(templates);
  }

  createProject(name: string): void {
    const trimmed = name.trim();
    validateProjectName(trimmed);
    const all = this.readAllProjects();
    if (all[trimmed]) {
      throw new Error(`A project named ${trimmed} already exists.`);
    }
    all[trimmed] = { files: {}, directories: [], recovery: {}, marker: 'starter' };
    this.writeAllProjects(all);
    const prefs = this.readPrefs();
    prefs.activeProject = trimmed;
    this.writePrefs(prefs);
    this.initialize(true);
  }

  createProjectFromTemplate(
    name: string,
    location: string,
    templateId: string,
    language?: string,
  ): void {
    const trimmedName = name.trim();
    const trimmedLocation = location.trim();
    validateProjectName(trimmedName);
    validateProjectLocation(trimmedLocation);
    const template = this.templateRegistry.find(templateId);
    if (!template) {
      throw new Error('The selected project template is not available.');
    }
    const selectedLanguage = language || template.language;
    if (!PROJECT_LANGUAGES.includes(selectedLanguage)) {
      throw new Error('Select a supported project language.');
    }
    const relativePath = trimmedLocation
      ? `${trimmedLocation.replace(/\/+$/, '')}/${trimmedName}`
      : trimmedName;

    const all = this.readAllProjects();
    if (all[relativePath]) {
      throw new Error(`A project already exists at ${relativePath}.`);
    }
    const files: Record<string, string> = {};
    const dirs = new Set<string>();
    for (const [path, contents] of Object.entries(template.files)) {
      validateRelativePath(path);
      files[path] = contents;
      for (const parent of parentDirectoriesOf(path)) dirs.add(parent);
    }
    all[relativePath] = {
      files,
      directories: [...dirs].sort(),
      recovery: {},
      marker: `${template.id}\n${selectedLanguage}`,
    };
    this.writeAllProjects(all);
    const prefs = this.readPrefs();
    prefs.activeProject = relativePath;
    prefs.seededProjects[relativePath] = true;
    this.writePrefs(prefs);
  }

  createGeneratedProject(folderName: string, files: Record<string, string>): void {
    const trimmed = folderName.trim();
    validateProjectName(trimmed);
    const entries = Object.entries(files);
    if (entries.length === 0 || entries.length > AI_GENERATED_MAX_FILES) {
      throw new Error(`Generated projects must contain between 1 and ${AI_GENERATED_MAX_FILES} files.`);
    }
    let totalBytes = 0;
    const paths = Object.keys(files);
    for (const path of paths) {
      validateRelativePath(path);
      if (paths.some((other) => other !== path && other.startsWith(`${path}/`))) {
        throw new Error('Generated project paths must be safe and cannot conflict.');
      }
      totalBytes += byteSize(files[path]);
      if (totalBytes > AI_GENERATED_MAX_TOTAL_BYTES) {
        throw new Error('Generated project files exceed the 1 MiB size limit.');
      }
    }
    const active = this.activeProject();
    const project = this.ensureProject(active);
    const prefix = `${trimmed}/`;
    if (
      project.directories.includes(trimmed) ||
      Object.keys(project.files).some((p) => p === trimmed || p.startsWith(prefix))
    ) {
      throw new Error(`A project folder named ${trimmed} already exists.`);
    }
    const dirs = new Set(project.directories);
    dirs.add(trimmed);
    for (const [path, content] of entries) {
      const fullPath = `${prefix}${path}`;
      project.files[fullPath] = content;
      for (const parent of parentDirectoriesOf(fullPath)) dirs.add(parent);
    }
    project.directories = [...dirs].sort();
    this.saveProjectData(active, project);
  }

  openProject(name: string): void {
    validateProjectLocation(name);
    const all = this.readAllProjects();
    if (!all[name]) {
      throw new Error(`Project ${name} is not available.`);
    }
    const prefs = this.readPrefs();
    prefs.activeProject = name;
    this.writePrefs(prefs);
  }

  async importProjectFromZip(
    name: string,
    data: ArrayBuffer | Blob | Uint8Array,
    location = '',
  ): Promise<void> {
    const trimmedName = name.trim();
    const trimmedLocation = location.trim();
    validateProjectName(trimmedName);
    validateProjectLocation(trimmedLocation);
    const relativePath = trimmedLocation
      ? `${trimmedLocation.replace(/\/+$/, '')}/${trimmedName}`
      : trimmedName;

    const all = this.readAllProjects();
    if (all[relativePath]) {
      throw new Error(`A project already exists at ${relativePath}.`);
    }

    const zip = await JSZip.loadAsync(data);
    const files: Record<string, string> = {};
    const dirs = new Set<string>();
    let entryCount = 0;
    let totalBytes = 0;

    for (const [rawName, entry] of Object.entries(zip.files)) {
      entryCount++;
      if (entryCount > MAX_ARCHIVE_ENTRIES) {
        throw new Error('The project archive has too many entries.');
      }
      const cleanPath = rawName.replace(/\/+$/, '');
      if (!cleanPath) continue;
      if (
        cleanPath.length > 4096 ||
        cleanPath.split('/').some((seg) => seg === '.recovery' || seg === '.git' || seg === '.codespace-project')
      ) {
        throw new Error('The project archive contains a reserved or oversized path.');
      }
      validateRelativePath(cleanPath);
      if (entry.dir) {
        dirs.add(cleanPath);
      } else {
        const bytes = await entry.async('uint8array');
        totalBytes += bytes.byteLength;
        if (bytes.byteLength > MAX_ARCHIVE_ENTRY_BYTES || totalBytes > MAX_ARCHIVE_TOTAL_BYTES) {
          throw new Error('The project archive exceeds the import size limit.');
        }
        const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
        files[cleanPath] = text;
        for (const parent of parentDirectoriesOf(cleanPath)) dirs.add(parent);
      }
    }

    if (Object.keys(files).length === 0 && dirs.size === 0) {
      throw new Error('The selected archive contains no project files.');
    }

    all[relativePath] = {
      files,
      directories: [...dirs].sort(),
      recovery: {},
      marker: 'imported',
    };
    this.writeAllProjects(all);
    const prefs = this.readPrefs();
    prefs.seededProjects[relativePath] = true;
    this.writePrefs(prefs);
  }

  async importProjectFromUrl(
    name: string,
    location: string,
    archiveUrl: string,
  ): Promise<void> {
    const trimmedUrl = archiveUrl.trim();
    let parsed: URL;
    try {
      parsed = new URL(trimmedUrl);
    } catch {
      throw new Error('Enter a valid HTTPS ZIP archive URL.');
    }
    if (parsed.protocol !== 'https:') {
      throw new Error('Project archive imports require HTTPS URLs.');
    }
    let response: Response;
    try {
      response = await fetch(trimmedUrl, { redirect: 'error' });
    } catch {
      throw new Error('Could not download the archive URL. Check CORS and HTTPS access.');
    }
    if (!response.ok) {
      throw new Error(`Archive download failed (HTTP ${response.status}).`);
    }
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_ARCHIVE_TOTAL_BYTES) {
      throw new Error('The downloaded archive exceeds the size limit.');
    }
    await this.importProjectFromZip(name, buffer, location);
  }

  async exportProjectZip(): Promise<Blob> {
    const project = this.ensureProject(this.activeProject());
    const zip = new JSZip();
    for (const dir of project.directories) {
      zip.folder(dir);
    }
    for (const [path, contents] of Object.entries(project.files)) {
      zip.file(path, contents);
    }
    return zip.generateAsync({ type: 'blob' });
  }

  saveGitClone(projectName: string, files: Record<string, string>): void {
    validateProjectName(projectName);
    const all = this.readAllProjects();
    if (all[projectName]) {
      throw new Error(`A project named ${projectName} already exists.`);
    }
    const dirs = new Set<string>();
    for (const path of Object.keys(files)) {
      for (const parent of parentDirectoriesOf(path)) dirs.add(parent);
    }
    all[projectName] = {
      files,
      directories: [...dirs].sort(),
      recovery: {},
      marker: 'github-clone',
    };
    this.writeAllProjects(all);
    const prefs = this.readPrefs();
    prefs.activeProject = projectName;
    prefs.seededProjects[projectName] = true;
    this.writePrefs(prefs);
  }

  readWorkspaceSnapshot(): LocalProjectSnapshot {
    const active = this.activeProject();
    const project = this.ensureProject(active);
    const files = Object.keys(project.files).sort();
    const directories = [...project.directories].sort();
    const saved = this.savedTabs().filter((t) => files.includes(t));
    const storedActive = this.activeFile();
    const selectedFile =
      (storedActive && files.includes(storedActive) ? storedActive : null) ??
      saved[saved.length - 1] ??
      files[0] ??
      null;
    const openTabs = [...new Set([...saved, ...(selectedFile ? [selectedFile] : [])])];
    this.saveActiveFile(selectedFile);
    this.saveTabs(openTabs);
    return {
      projectName: active,
      projectNames: this.projectNames(),
      files,
      directories,
      openTabs,
      activeFile: selectedFile,
      activeContents: selectedFile ? (project.recovery[selectedFile] ?? project.files[selectedFile] ?? '') : null,
    };
  }

  listFiles(): string[] {
    return Object.keys(this.ensureProject(this.activeProject()).files).sort();
  }

  listDirectories(): string[] {
    return [...this.ensureProject(this.activeProject()).directories].sort();
  }

  readFile(path: string): string {
    validateRelativePath(path);
    const project = this.ensureProject(this.activeProject());
    if (!Object.prototype.hasOwnProperty.call(project.files, path)) {
      throw new Error('The selected file no longer exists.');
    }
    return project.files[path];
  }

  saveFile(path: string, contents: string): void {
    validateRelativePath(path);
    if (byteSize(contents) > MAX_EDITOR_FILE_BYTES) {
      throw new Error(`The file ${path} exceeds the 4 MiB editor limit.`);
    }
    const active = this.activeProject();
    const project = this.ensureProject(active);
    project.files[path] = contents;
    const dirs = new Set(project.directories);
    for (const parent of parentDirectoriesOf(path)) dirs.add(parent);
    project.directories = [...dirs].sort();
    this.saveProjectData(active, project);
  }

  saveRecovery(path: string, contents: string): void {
    validateRelativePath(path);
    if (byteSize(contents) > MAX_EDITOR_FILE_BYTES) return;
    const active = this.activeProject();
    const project = this.ensureProject(active);
    project.recovery[path] = contents;
    this.saveProjectData(active, project);
  }

  readRecovery(path: string): string | null {
    validateRelativePath(path);
    const project = this.ensureProject(this.activeProject());
    return Object.prototype.hasOwnProperty.call(project.recovery, path)
      ? project.recovery[path]
      : null;
  }

  clearRecovery(path: string): void {
    const active = this.activeProject();
    const project = this.ensureProject(active);
    if (Object.prototype.hasOwnProperty.call(project.recovery, path)) {
      delete project.recovery[path];
      this.saveProjectData(active, project);
    }
  }

  createFile(path: string): void {
    const trimmed = path.trim();
    validateRelativePath(trimmed);
    const active = this.activeProject();
    const project = this.ensureProject(active);
    if (Object.prototype.hasOwnProperty.call(project.files, trimmed) || project.directories.includes(trimmed)) {
      throw new Error(`An item named ${trimmed} already exists.`);
    }
    project.files[trimmed] = '';
    const dirs = new Set(project.directories);
    for (const parent of parentDirectoriesOf(trimmed)) dirs.add(parent);
    project.directories = [...dirs].sort();
    this.saveProjectData(active, project);
  }

  createFolder(path: string): void {
    const trimmed = path.trim().replace(/\/+$/, '');
    validateRelativePath(trimmed);
    const active = this.activeProject();
    const project = this.ensureProject(active);
    if (project.directories.includes(trimmed) || Object.prototype.hasOwnProperty.call(project.files, trimmed)) {
      throw new Error(`An item named ${trimmed} already exists.`);
    }
    const dirs = new Set(project.directories);
    dirs.add(trimmed);
    for (const parent of parentDirectoriesOf(trimmed)) dirs.add(parent);
    project.directories = [...dirs].sort();
    this.saveProjectData(active, project);
  }

  movePath(sourcePath: string, destinationPath: string): void {
    const src = sourcePath.trim().replace(/\/+$/, '');
    const dst = destinationPath.trim().replace(/\/+$/, '');
    validateRelativePath(src);
    validateRelativePath(dst);
    const active = this.activeProject();
    const project = this.ensureProject(active);
    const isFile = Object.prototype.hasOwnProperty.call(project.files, src);
    const isDir = project.directories.includes(src);
    if (!isFile && !isDir) {
      throw new Error('The selected item no longer exists.');
    }
    if (Object.prototype.hasOwnProperty.call(project.files, dst) || project.directories.includes(dst)) {
      throw new Error(`An item named ${dst} already exists.`);
    }
    if (isDir && (dst === src || dst.startsWith(`${src}/`))) {
      throw new Error('A folder cannot be moved into itself.');
    }
    const srcPrefix = `${src}/`;
    const dstPrefix = `${dst}/`;

    if (isFile) {
      if (Object.prototype.hasOwnProperty.call(project.recovery, src)) {
        throw new Error('Open and save recovered edits before renaming or moving this item.');
      }
      project.files[dst] = project.files[src];
      delete project.files[src];
      const dirs = new Set(project.directories);
      for (const parent of parentDirectoriesOf(dst)) dirs.add(parent);
      project.directories = [...dirs].sort();
    } else {
      if (Object.keys(project.recovery).some((p) => p.startsWith(srcPrefix))) {
        throw new Error('Open and save recovered edits before renaming or moving this item.');
      }
      const nextFiles: Record<string, string> = {};
      for (const [k, v] of Object.entries(project.files)) {
        if (k.startsWith(srcPrefix)) {
          nextFiles[dstPrefix + k.slice(srcPrefix.length)] = v;
        } else {
          nextFiles[k] = v;
        }
      }
      const dirs = new Set<string>();
      for (const d of project.directories) {
        if (d === src) dirs.add(dst);
        else if (d.startsWith(srcPrefix)) dirs.add(dstPrefix + d.slice(srcPrefix.length));
        else dirs.add(d);
      }
      for (const parent of parentDirectoriesOf(dst)) dirs.add(parent);
      project.files = nextFiles;
      project.directories = [...dirs].sort();
    }
    this.saveProjectData(active, project);
  }

  deletePath(path: string): void {
    const target = path.trim().replace(/\/+$/, '');
    validateRelativePath(target);
    const active = this.activeProject();
    const project = this.ensureProject(active);
    const isFile = Object.prototype.hasOwnProperty.call(project.files, target);
    const isDir = project.directories.includes(target);
    if (!isFile && !isDir) {
      throw new Error('The selected item no longer exists.');
    }
    const prefix = `${target}/`;
    if (isFile) {
      delete project.files[target];
      delete project.recovery[target];
    } else {
      for (const k of Object.keys(project.files)) {
        if (k.startsWith(prefix)) delete project.files[k];
      }
      for (const k of Object.keys(project.recovery)) {
        if (k.startsWith(prefix)) delete project.recovery[k];
      }
      project.directories = project.directories.filter((d) => d !== target && !d.startsWith(prefix));
    }
    this.saveProjectData(active, project);
  }

  searchFiles(query: string): ProjectSearchSnapshot {
    const needle = query.trim().toLowerCase();
    if (!needle) return { results: [], truncated: false };
    const project = this.ensureProject(this.activeProject());
    const results: ProjectSearchResult[] = [];
    let scannedBytes = 0;
    let truncated = false;

    for (const path of Object.keys(project.files).sort()) {
      const content = project.files[path];
      const size = byteSize(content);
      if (size > MAX_SEARCH_FILE_BYTES) {
        truncated = true;
        continue;
      }
      if (scannedBytes + size > MAX_SEARCH_TOTAL_BYTES) {
        truncated = true;
        break;
      }
      scannedBytes += size;
      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(needle)) {
          results.push({
            path,
            lineNumber: i + 1,
            linePreview: lines[i].trim().slice(0, MAX_SEARCH_PREVIEW_LENGTH),
          });
          if (results.length >= MAX_SEARCH_RESULTS) {
            truncated = true;
            break;
          }
        }
      }
      if (results.length >= MAX_SEARCH_RESULTS) break;
    }
    return { results, truncated };
  }

  savedTabs(): string[] {
    return this.readPrefs().tabs[this.activeProject()] ?? [];
  }

  saveTabs(tabs: string[]): void {
    const prefs = this.readPrefs();
    prefs.tabs[this.activeProject()] = tabs;
    this.writePrefs(prefs);
  }

  activeFile(): string | null {
    return this.readPrefs().activeFiles[this.activeProject()] ?? null;
  }

  saveActiveFile(name: string | null): void {
    const prefs = this.readPrefs();
    prefs.activeFiles[this.activeProject()] = name;
    this.writePrefs(prefs);
  }

  savedPanel(key: string, fallback: boolean): boolean {
    const val = this.readPrefs().panels[key];
    return typeof val === 'boolean' ? val : fallback;
  }

  savePanel(key: string, expanded: boolean): void {
    const prefs = this.readPrefs();
    prefs.panels[key] = expanded;
    this.writePrefs(prefs);
  }

  savedPanelSize(key: string, fallback: number): number {
    const val = this.readPrefs().panelSizes[key];
    return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  }

  savePanelSize(key: string, size: number): void {
    const prefs = this.readPrefs();
    prefs.panelSizes[key] = size;
    this.writePrefs(prefs);
  }

  savedSelection(key: string, fallback: string): string {
    return this.readPrefs().selections[key] ?? fallback;
  }

  saveSelection(key: string, selection: string): void {
    const prefs = this.readPrefs();
    prefs.selections[key] = selection;
    this.writePrefs(prefs);
  }

  readProjectFilesMap(projectName: string): Record<string, string> {
    const all = this.readAllProjects();
    return { ...(all[projectName]?.files ?? {}) };
  }
}
