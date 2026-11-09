// backend/server.test.js
const request = require("supertest");
const app = require("./server");

describe("GET /", () => {
  let server;

  // Start the server on a random free port before tests run
  beforeAll((done) => {
    server = app.listen(0, done);
  });

  // Explicitly close the server socket after tests finish
  afterAll((done) => {
    server.close(done);
  });

  it("should return hello world and database status", async () => {
    const res = await request(server).get("/");
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("message", "Hello World from Backend!");
  });
});
