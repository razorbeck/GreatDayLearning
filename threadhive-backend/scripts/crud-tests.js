import path from "node:path";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";
import mongoose from "mongoose";

import User from "../models/User.js";
import Subreddit from "../models/Subreddit.js";
import Thread from "../models/Thread.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");

dotenv.config({ path: path.join(projectRoot, ".env") });

if (!process.env.MONGODB_URI) {
  console.error("Missing MONGODB_URI in .env");
  process.exit(1);
}

const testRunTag = `crudtest-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

let testUserA = null;
let testUserB = null;
let testSubredditA = null;
let testSubredditB = null;
let testThreadA = null;
let testThreadB = null;
let testThreadC = null;

const results = {
  passed: 0,
  failed: 0,
};

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function runTest(name, fn) {
  try {
    await fn();
    results.passed += 1;
    console.log(`PASS ${name}`);
  } catch (error) {
    results.failed += 1;
    console.log(`FAIL ${name}`);
    console.error(`  ${error.message}`);
  }
}

async function cleanupTestData() {
  await Thread.deleteMany({
    $or: [{ title: new RegExp(`^${testRunTag}`) }, { content: new RegExp(`^${testRunTag}`) }],
  });

  await Subreddit.deleteMany({ name: new RegExp(`^${testRunTag}`) });

  await User.deleteMany({
    $or: [{ email: new RegExp(`^${testRunTag}`) }, { name: new RegExp(`^${testRunTag}`) }],
  });
}

async function main() {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  console.log("Connected to MongoDB");

  try {
    await cleanupTestData();

    await runTest("1. Create User A", async () => {
      testUserA = await User.create({
        name: `${testRunTag}-ethan`,
        email: `${testRunTag}.ethan@example.com`,
        password: "secret123",
        createdAt: new Date("2024-01-10T10:00:00.000Z"),
      });
      assert(Boolean(testUserA?._id), "User A was not created");
    });

    await runTest("2. Create User B", async () => {
      testUserB = await User.create({
        name: `${testRunTag}-diana`,
        email: `${testRunTag}.diana@example.com`,
        password: "secret456",
        createdAt: new Date("2024-01-11T11:00:00.000Z"),
      });
      assert(Boolean(testUserB?._id), "User B was not created");
    });

    await runTest("3. Reject duplicate user email", async () => {
      let duplicateRejected = false;
      try {
        await User.create({
          name: `${testRunTag}-dup`,
          email: `${testRunTag}.ethan@example.com`,
          password: "another-pass",
          createdAt: new Date(),
        });
      } catch {
        duplicateRejected = true;
      }
      assert(duplicateRejected, "Duplicate email was unexpectedly allowed");
    });

    await runTest("4. Create Subreddit A", async () => {
      testSubredditA = await Subreddit.create({
        name: `${testRunTag}-programming`,
        description: "Programming discussions",
        author: testUserA._id,
        createdAt: new Date("2024-01-12T12:00:00.000Z"),
      });
      assert(Boolean(testSubredditA?._id), "Subreddit A was not created");
    });

    await runTest("5. Create Subreddit B", async () => {
      testSubredditB = await Subreddit.create({
        name: `${testRunTag}-javascript`,
        description: "JavaScript topics",
        author: testUserB._id,
        createdAt: new Date("2024-01-13T12:00:00.000Z"),
      });
      assert(Boolean(testSubredditB?._id), "Subreddit B was not created");
    });

    await runTest("6. Create Thread A", async () => {
      testThreadA = await Thread.create({
        title: `${testRunTag}-thread-a`,
        content: `${testRunTag}-content-a`,
        author: testUserA._id,
        subreddit: testSubredditA._id,
        upvotes: 1,
        downvotes: 0,
        voteCount: 1,
        createdAt: new Date("2024-02-01T00:00:00.000Z"),
      });
      assert(Boolean(testThreadA?._id), "Thread A was not created");
    });

    await runTest("7. Create Thread B", async () => {
      testThreadB = await Thread.create({
        title: `${testRunTag}-thread-b`,
        content: `${testRunTag}-content-b`,
        author: testUserA._id,
        subreddit: testSubredditA._id,
        upvotes: 3,
        downvotes: 1,
        voteCount: 2,
        createdAt: new Date("2024-02-15T00:00:00.000Z"),
      });
      assert(Boolean(testThreadB?._id), "Thread B was not created");
    });

    await runTest("8. Create Thread C", async () => {
      testThreadC = await Thread.create({
        title: `${testRunTag}-thread-c`,
        content: `${testRunTag}-content-c`,
        author: testUserB._id,
        subreddit: testSubredditB._id,
        upvotes: 5,
        downvotes: 0,
        voteCount: 5,
        createdAt: new Date("2024-03-01T00:00:00.000Z"),
      });
      assert(Boolean(testThreadC?._id), "Thread C was not created");
    });

    await runTest("9. Read user by email", async () => {
      const found = await User.findOne({ email: `${testRunTag}.ethan@example.com` });
      assert(found?.name === `${testRunTag}-ethan`, "Could not read user by email");
    });

    await runTest("10. Read subreddits by author", async () => {
      const found = await Subreddit.find({ author: testUserA._id });
      assert(found.length >= 1, "No subreddits found for user A");
    });

    await runTest("11. Read thread by title", async () => {
      const found = await Thread.findOne({ title: `${testRunTag}-thread-a` });
      assert(found?.content === `${testRunTag}-content-a`, "Thread content mismatch");
    });

    await runTest("12. Populate thread author", async () => {
      const found = await Thread.findById(testThreadA._id).populate("author");
      assert(found?.author?.email === `${testRunTag}.ethan@example.com`, "Author populate failed");
    });

    await runTest("13. Read threads with at least 2 upvotes", async () => {
      const found = await Thread.find({ upvotes: { $gte: 2 }, title: new RegExp(`^${testRunTag}`) });
      assert(found.length === 2, `Expected 2 threads, got ${found.length}`);
    });

    await runTest("14. Read threads created after Jan 1, 2024", async () => {
      const found = await Thread.find({
        createdAt: { $gt: new Date("2024-01-01T00:00:00.000Z") },
        title: new RegExp(`^${testRunTag}`),
      });
      assert(found.length === 3, `Expected 3 threads, got ${found.length}`);
    });

    await runTest("15. Update user name", async () => {
      const updated = await User.findByIdAndUpdate(
        testUserA._id,
        { name: `${testRunTag}-ethan-updated` },
        { new: true }
      );
      assert(updated?.name === `${testRunTag}-ethan-updated`, "User name update failed");
    });

    await runTest("16. Update subreddit description", async () => {
      const updated = await Subreddit.findByIdAndUpdate(
        testSubredditA._id,
        { description: "Updated description" },
        { new: true }
      );
      assert(updated?.description === "Updated description", "Subreddit description update failed");
    });

    await runTest("17. Update thread title", async () => {
      const updated = await Thread.findByIdAndUpdate(
        testThreadA._id,
        { title: `${testRunTag}-thread-a-renamed` },
        { new: true }
      );
      assert(updated?.title === `${testRunTag}-thread-a-renamed`, "Thread title update failed");
    });

    await runTest("18. Update thread vote fields", async () => {
      await Thread.updateOne({ _id: testThreadB._id }, { $inc: { upvotes: 2 }, $set: { voteCount: 4 } });
      const found = await Thread.findById(testThreadB._id);
      assert(found?.upvotes === 5 && found?.voteCount === 4, "Thread vote update failed");
    });

    await runTest("19. Delete one thread", async () => {
      await Thread.findByIdAndDelete(testThreadC._id);
      const found = await Thread.findById(testThreadC._id);
      assert(found === null, "Thread C was not deleted");
    });

    await runTest("20. Delete subreddits and related threads", async () => {
      await Thread.deleteMany({ subreddit: { $in: [testSubredditA._id, testSubredditB._id] } });
      await Subreddit.deleteMany({ _id: { $in: [testSubredditA._id, testSubredditB._id] } });

      const remainingThreads = await Thread.countDocuments({
        subreddit: { $in: [testSubredditA._id, testSubredditB._id] },
      });
      const remainingSubs = await Subreddit.countDocuments({
        _id: { $in: [testSubredditA._id, testSubredditB._id] },
      });

      assert(remainingThreads === 0, "Related threads were not deleted");
      assert(remainingSubs === 0, "Subreddits were not deleted");
    });

    console.log("\nTest Summary");
    console.log(`Passed: ${results.passed}`);
    console.log(`Failed: ${results.failed}`);
    console.log(`Total: ${results.passed + results.failed}`);

    process.exitCode = results.failed > 0 ? 1 : 0;
  } finally {
    await cleanupTestData();
    await mongoose.disconnect();
    console.log("Disconnected from MongoDB");
  }
}

main().catch((error) => {
  console.error("Fatal error running CRUD tests", error);
  process.exit(1);
});
