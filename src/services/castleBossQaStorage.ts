import { decodeQaRun, openQaRuns } from "./qaRunStorage";
const slots = openQaRuns("castle");
export const decodeCastleBossQa = (data: unknown) => decodeQaRun("castle", data);
export const saveCastleBossQa = slots.save;
export const loadCastleBossQa = slots.load;
