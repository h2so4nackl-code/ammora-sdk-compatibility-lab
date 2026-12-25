import {compareReplay} from "./compare-replay.mjs";import test from "node:test";import assert from "node:assert/strict";
const report=()=>({schemaVersion:2,sdk:"0.4.3",chainId:91342,registry:"0x"+"1".repeat(40),slot:"giwa",blockNumber:"4",blockHash:"0x"+"a".repeat(64),snapshotSha256:"b".repeat(64),nextConfigId:"2",testedIds:["1"],rows:[{id:"1",sample:"x",classification:"BOTH_REJECT",candidate:{reason:"fee"}}]});
test("same rows can agree despite different SDK versions",()=>{const a=report();assert.equal(compareReplay(a,{...a,sdk:"0.4.4"}).status,"MATCH_CHECKED_ROWS");});
test("changed rejection reason remains a difference",()=>{const a=report(),b=report();b.rows[0].candidate.reason="capacity";assert.equal(compareReplay(a,b).status,"DIFFERENCE");});
test("different block or digest cannot be compared",()=>{const a=report();assert.throws(()=>compareReplay(a,{...a,blockNumber:"5"}),/different capture/);assert.throws(()=>compareReplay(a,{...a,snapshotSha256:"c".repeat(64)}),/different capture/);});
test("duplicate rows are rejected rather than hiding discrepancies",()=>{const a=report();a.rows.push(a.rows[0]);assert.throws(()=>compareReplay(a,a),/Duplicate replay row/);});
test("missing entire Config coverage is an error",()=>{const a=report();a.testedIds.push("2");assert.throws(()=>compareReplay(a,a),/Missing Config coverage/);});
test("same read failure is inconclusive, not success",()=>{const a=report();a.rows[0].classification="READ_OR_CHECK_ERROR";assert.equal(compareReplay(a,a).status,"INCONCLUSIVE");});
test("additional sample is a difference, not another Config",()=>{const a=report(),b=report();b.rows.push({...b.rows[0],sample:"y"});const r=compareReplay(a,b);assert.equal(r.status,"DIFFERENCE");assert.equal(r.configs,1);assert.equal(r.comparedRows,2);});
