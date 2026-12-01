/** Text files by path. Obsidian's vault adapter implements it; tests fake it. */
export interface FileStore {
  exists(path: string): Promise<boolean>;
  read(path: string): Promise<string>;
  write(path: string, data: string): Promise<void>;
}
