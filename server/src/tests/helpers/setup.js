import { connectTestDB, closeTestDB, clearTestDB } from './testDb.js';

let dbUri;

beforeAll(async () => {
  dbUri = await connectTestDB();
});

afterEach(async () => {
  await clearTestDB();
});

afterAll(async () => {
  await closeTestDB();
});

export { dbUri };
