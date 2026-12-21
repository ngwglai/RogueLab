import { decodeQaRun, openQaRuns } from "./qaRunStorage";
const slots = openQaRuns("garden");
export const decodeGardenQa = (data: unknown) => decodeQaRun("garden", data);
export const saveGardenQaRun = slots.save;
export const loadGardenQaRun = slots.load;
