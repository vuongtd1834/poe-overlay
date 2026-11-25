/** Shared test helpers: fs-backed game data source + fixture loader. */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { initGameData, type GameDataSource } from "../../assets/data";

const DATA_DIR = resolve(__dirname, "../../../public/data/en");
const FIXTURE_DIR = resolve(__dirname, "../__fixtures__");

export const fsDataSource: GameDataSource = {
  loadText: async (file) => readFileSync(resolve(DATA_DIR, file), "utf8"),
};

export const loadTestGameData = () => initGameData(fsDataSource);

export const fixtureNames = (): string[] =>
  readdirSync(FIXTURE_DIR)
    .filter((f) => f.endsWith(".txt"))
    .map((f) => f.slice(0, -4))
    .sort();

export const fixture = (name: string): string =>
  readFileSync(resolve(FIXTURE_DIR, `${name}.txt`), "utf8");
