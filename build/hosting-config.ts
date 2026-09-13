import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

export type HostingConfig = {
  d1: string | null;
  r2: string | null;
  project_id?: string | null;
};

export const trackedHostingConfig: HostingConfig = {
  d1: "DB",
  r2: null,
};

function normalizeHostingConfig(config: Partial<HostingConfig>): HostingConfig {
  const normalized: HostingConfig = {
    d1: typeof config.d1 === "string" ? config.d1 : trackedHostingConfig.d1,
    r2: typeof config.r2 === "string" ? config.r2 : trackedHostingConfig.r2,
  };

  if (typeof config.project_id === "string") {
    normalized.project_id = config.project_id;
  }

  return normalized;
}

export async function loadHostingConfig(
  root = process.cwd(),
): Promise<HostingConfig> {
  const localConfigPath = resolve(root, ".openai", "hosting.json");

  try {
    const localConfig = JSON.parse(
      await readFile(localConfigPath, "utf8"),
    ) as Partial<HostingConfig>;
    return normalizeHostingConfig(localConfig);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }

  return trackedHostingConfig;
}
