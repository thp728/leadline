/**
 * An error the user can act on: one sentence saying what went wrong, plus `help`
 * lines giving the next thing to try. The CLI prints it as its error document
 * (ADR-0004) and exits 1. Anything else thrown is a bug.
 */
export class LeadlineError extends Error {
  readonly help: readonly string[];

  constructor(message: string, help: readonly string[] = []) {
    super(message);
    this.name = "LeadlineError";
    this.help = help;
  }
}
