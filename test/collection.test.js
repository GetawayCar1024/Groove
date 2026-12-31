import test from "node:test";
import assert from "node:assert/strict";

import { mergeCollections } from "../src/collection.js";

const album = (id, count, extra = {}) => ({ id, title: id, image: `${id}.jpg`, count, weight: count, manual: false, hidden: false, ...extra });
const track = (id, albumId) => ({ id, albumId });

test("merging adds new albums and sums counts of shared ones", () => {
  const current = {
    name: "Mix",
    trackCount: 3,
    albums: [album("a", 2), album("b", 1)],
    tracks: [track("t1", "a"), track("t2", "a"), track("t3", "b")]
  };

  const incoming = {
    name: "Liked songs",
    trackCount: 3,
    albums: [album("a", 2), album("c", 1)],
    // t2 is already in the mix; t4 is new on album a; t5 on a new album.
    tracks: [track("t2", "a"), track("t4", "a"), track("t5", "c")]
  };

  const merged = mergeCollections(current, incoming);

  assert.equal(merged.name, "Mix + Liked songs");
  assert.deepEqual(merged.albums.map(a => [a.id, a.count, a.weight]), [["a", 3], ["b", 1], ["c", 1]].map(([id, n]) => [id, n, n]));
  assert.equal(merged.trackCount, 5, "the repeated song counts once");
  assert.deepEqual(merged.tracks.map(t => t.id), ["t1", "t2", "t3", "t4", "t5"]);
});

test("albums also match by cover image, and manual weights are kept", () => {
  const current = { name: "A", trackCount: 2, albums: [album("x", 2, { manual: true, weight: 9 })], tracks: [] };
  const incoming = { name: "A", trackCount: 1, albums: [album("y", 1, { image: "x.jpg" })], tracks: [] };

  const merged = mergeCollections(current, incoming);

  assert.equal(merged.name, "A");
  assert.equal(merged.albums.length, 1);
  assert.equal(merged.albums[0].count, 3);
  assert.equal(merged.albums[0].weight, 9, "a hand-set weight is not overwritten");
});

test("the current collection is not modified", () => {
  const current = { name: "A", trackCount: 1, albums: [album("x", 1)], tracks: [track("t", "x")] };
  mergeCollections(current, { name: "B", trackCount: 1, albums: [album("x", 1)], tracks: [track("u", "x")] });

  assert.equal(current.albums[0].count, 1);
  assert.equal(current.tracks.length, 1);
});
