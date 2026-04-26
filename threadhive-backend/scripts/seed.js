import fs from "node:fs/promises";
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
const dataDir = path.join(projectRoot, "data");

const dataFiles = {
  users: path.join(dataDir, "users.json"),
  subreddits: path.join(dataDir, "subreddits.json"),
  threads: path.join(dataDir, "threads.json"),
};

function logStep(message) {
  console.log(`[seed] ${message}`);
}

async function readJson(filePath) {
  const raw = await fs.readFile(filePath, "utf-8");
  return JSON.parse(raw);
}

function ensureArray(name, value) {
  if (!Array.isArray(value)) {
    throw new Error(`${name} seed file must contain a JSON array.`);
  }
}

function ensureUniqueIds(name, documents) {
  const ids = new Set();

  for (const document of documents) {
    if (!document._id || !mongoose.Types.ObjectId.isValid(document._id)) {
      throw new Error(`${name} contains an invalid _id: ${document._id}`);
    }

    if (ids.has(document._id)) {
      throw new Error(`${name} contains a duplicate _id: ${document._id}`);
    }

    ids.add(document._id);
  }

  return ids;
}

function castObjectId(value, fieldName) {
  if (!mongoose.Types.ObjectId.isValid(value)) {
    throw new Error(`Invalid ObjectId in ${fieldName}: ${value}`);
  }

  return new mongoose.Types.ObjectId(value);
}

function normalizeUsers(users) {
  return users.map((user) => ({
    ...user,
    _id: castObjectId(user._id, "users._id"),
    createdAt: new Date(user.createdAt),
  }));
}

function normalizeSubreddits(subreddits, userIds) {
  return subreddits.map((subreddit) => {
    if (!userIds.has(subreddit.author)) {
      throw new Error(`Subreddit ${subreddit.name} references missing user ${subreddit.author}`);
    }

    return {
      ...subreddit,
      _id: castObjectId(subreddit._id, "subreddits._id"),
      author: castObjectId(subreddit.author, `subreddits.${subreddit.name}.author`),
      createdAt: new Date(subreddit.createdAt),
    };
  });
}

function normalizeThreads(threads, userIds, subredditIds) {
  return threads.map((thread) => {
    if (!userIds.has(thread.author)) {
      throw new Error(`Thread ${thread.title} references missing user ${thread.author}`);
    }

    if (!subredditIds.has(thread.subreddit)) {
      throw new Error(`Thread ${thread.title} references missing subreddit ${thread.subreddit}`);
    }

    if (thread.voteCount !== thread.upvotes - thread.downvotes) {
      throw new Error(`Thread ${thread.title} has an invalid voteCount.`);
    }

    return {
      ...thread,
      _id: castObjectId(thread._id, "threads._id"),
      author: castObjectId(thread.author, `threads.${thread.title}.author`),
      subreddit: castObjectId(thread.subreddit, `threads.${thread.title}.subreddit`),
      createdAt: new Date(thread.createdAt),
    };
  });
}

async function loadSeedData() {
  const [users, subreddits, threads] = await Promise.all([
    readJson(dataFiles.users),
    readJson(dataFiles.subreddits),
    readJson(dataFiles.threads),
  ]);

  ensureArray("users", users);
  ensureArray("subreddits", subreddits);
  ensureArray("threads", threads);

  const userIds = ensureUniqueIds("users", users);
  const subredditIds = ensureUniqueIds("subreddits", subreddits);
  ensureUniqueIds("threads", threads);

  return {
    users: normalizeUsers(users),
    subreddits: normalizeSubreddits(subreddits, userIds),
    threads: normalizeThreads(threads, userIds, subredditIds),
  };
}

async function connectToDatabase() {
  dotenv.config({ path: path.join(projectRoot, ".env") });

  if (!process.env.MONGODB_URI) {
    throw new Error("Missing MONGODB_URI in .env");
  }

  logStep("Connecting to MongoDB");
  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000,
  });
  logStep("Connected to MongoDB");
}

async function clearDatabase() {
  logStep("Clearing existing threads, subreddits, and users");
  await Thread.deleteMany({});
  await Subreddit.deleteMany({});
  await User.deleteMany({});
  logStep("Existing data cleared");
}

async function insertSeedData(seedData) {
  logStep(`Inserting ${seedData.users.length} users`);
  await User.insertMany(seedData.users, { ordered: true });

  logStep(`Inserting ${seedData.subreddits.length} subreddits`);
  await Subreddit.insertMany(seedData.subreddits, { ordered: true });

  logStep(`Inserting ${seedData.threads.length} threads`);
  await Thread.insertMany(seedData.threads, { ordered: true });

  logStep("Seed data inserted successfully");
}

async function main() {
  try {
    logStep("Loading seed fixtures");
    const seedData = await loadSeedData();
    await connectToDatabase();
    await clearDatabase();
    await insertSeedData(seedData);

    logStep(
      `Completed: ${seedData.users.length} users, ${seedData.subreddits.length} subreddits, ${seedData.threads.length} threads`
    );
  } catch (error) {
    console.error("[seed] Failed to seed database", error);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
      logStep("Disconnected from MongoDB");
    }
  }
}

await main();