export const STUDIO_VERSION = '0.1.0';
export const SUPPORTED_EXTENSION_API_VERSION = 1;
export const DEFAULT_PROJECT_NAME = 'StarterProject';

export interface ExecutionOutput {
  id: number;
  text: string;
  isError: boolean;
  timestamp: number;
}
