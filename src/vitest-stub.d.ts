// Stub declaration for vitest — allows tsc to compile tests before vitest is installed.
// Delete this file once vitest is added as a devDependency.
declare module "vitest" {
  export const describe: any;
  export const it: any;
  export const expect: any;
  export const vi: any;
  export const beforeAll: any;
  export const afterAll: any;
  export const beforeEach: any;
  export const afterEach: any;
}
