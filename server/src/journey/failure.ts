export class Failure extends Error {
  constructor(readonly status: number) {
    super();
  }
}
