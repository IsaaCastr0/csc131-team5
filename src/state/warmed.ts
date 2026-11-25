/** Remembers that the runner just finished the warm-up, so the run screen can show it. */
let warmed = false;
export const markWarmed = (v = true) => {
  warmed = v;
};
export const isWarmed = () => warmed;
