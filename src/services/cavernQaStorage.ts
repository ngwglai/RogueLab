import { decodeQaRun, openQaRuns } from "./qaRunStorage";
const slots = openQaRuns("cavern");
export const decodeCavernQa = (data: unknown) => decodeQaRun("cavern", data);
export const saveCavernQaRun = slots.save;
export const loadCavernQaRun = slots.load;
