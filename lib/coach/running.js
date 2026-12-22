/** Answers being written by this server process, so Stop takes effect at once when it lands here. */
export const running = (globalThis.__coachRunning ||= new Map());
