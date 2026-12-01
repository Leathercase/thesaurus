import type { FileStore } from "../ports/FileStore";

/**
 * When the plugin's folder changes name, the writer's settings, history and
 * answers stay behind in the old one. Copies each file the new folder does
 * not have yet; never overwrites, never touches the old folder, and one file
 * failing does not stop the rest. Returns the names copied.
 */
export async function carryOverData(store: FileStore, fromDir: string, toDir: string, names: readonly string[]): Promise<string[]> {
  const copied: string[] = [];
  for (const name of names) {
    try {
      const from = `${fromDir}/${name}`, to = `${toDir}/${name}`;
      if (!(await store.exists(from)) || (await store.exists(to))) continue;
      await store.write(to, await store.read(from));
      copied.push(name);
    } catch {
      // A file that cannot be copied is left for the writer; the plugin starts without it.
    }
  }
  return copied;
}
