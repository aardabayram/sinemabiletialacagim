import {test} from "node:test";
import assert from "node:assert/strict";
import {hallTypes,matchesHall,hallLabels} from "../src/lib/cineverse/hallTypes";
test("standard excludes special halls",()=>{
  assert.deepEqual(hallTypes(undefined,"2D - ALTY"),["standard"]);
  assert.equal(matchesHall("premium-cinema","3D - ALTY",["standard"]),false);
  assert.equal(matchesHall(undefined,"2D - ALTY",["standard"]),true);
});
test("known aliases and multiselect",()=>{
  assert.deepEqual(hallTypes("IMAX, Screen-X"),["imax","screenx"]);
  assert.equal(matchesHall("sky-box","2D",["imax","skybox"]),true);
  assert.equal(matchesHall("4DX","ALTY",["imax","skybox"]),false);
  assert.deepEqual(hallLabels("premium-cinema"),["Premium Cinema"]);
});
test("unknown technologies are not mislabeled as standard",()=>{
  assert.deepEqual(hallTypes("new-special-hall"),["other"]);
  assert.equal(matchesHall("new-special-hall",undefined,[]),true);
});
