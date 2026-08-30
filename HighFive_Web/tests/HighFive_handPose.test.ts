import assert from "node:assert/strict"
import test from "node:test"

import {evaluateGesturePose, evaluateHighFivePose, HighFive_Point} from "../app/HighFive_handPose"

const OPEN_PALM: HighFive_Point[] = [
  {x: 320, y: 360},
  {x: 290, y: 330}, {x: 265, y: 300}, {x: 245, y: 270}, {x: 225, y: 245},
  {x: 285, y: 300}, {x: 280, y: 245}, {x: 278, y: 195}, {x: 275, y: 145},
  {x: 315, y: 290}, {x: 315, y: 225}, {x: 315, y: 170}, {x: 315, y: 115},
  {x: 345, y: 300}, {x: 350, y: 240}, {x: 355, y: 190}, {x: 360, y: 145},
  {x: 375, y: 315}, {x: 390, y: 270}, {x: 400, y: 230}, {x: 410, y: 195},
]

test("accepts a centered, well-sized open palm", () => {
  const result = evaluateHighFivePose(OPEN_PALM, 640, 480)
  assert.equal(result.valid, true)
  assert.equal(result.extendedFingers, 4)
  assert.equal(result.message, "Perfect — hold it there")
})

test("rejects a closed long finger", () => {
  const points = OPEN_PALM.map((point) => ({...point}))
  points[8] = {x: 292, y: 282}
  const result = evaluateHighFivePose(points, 640, 480)
  assert.equal(result.valid, false)
  assert.match(result.message, /Open your palm/)
})

test("guides an open palm back toward the center", () => {
  const points = OPEN_PALM.map((point) => ({x: point.x + 170, y: point.y}))
  const result = evaluateHighFivePose(points, 640, 480)
  assert.equal(result.valid, false)
  assert.equal(result.message, "Move your hand into the guide")
})

test("asks a distant open palm to come closer", () => {
  const center = {x: 320, y: 235}
  const points = OPEN_PALM.map((point) => ({
    x: center.x + (point.x - center.x) * 0.4,
    y: center.y + (point.y - center.y) * 0.4,
  }))
  const result = evaluateHighFivePose(points, 640, 480)
  assert.equal(result.valid, false)
  assert.equal(result.message, "Come a little closer")
})

test("does not invent a hand when landmarks are missing", () => {
  const result = evaluateHighFivePose(null, 640, 480)
  assert.equal(result.valid, false)
  assert.equal(result.message, "Raise one hand into view")
})

test("recognizes a V with only the index and middle fingers raised", () => {
  const points = OPEN_PALM.map((point) => ({...point}))
  points[14] = {x: 348, y: 325}; points[15] = {x: 330, y: 333}; points[16] = {x: 340, y: 310}
  points[18] = {x: 390, y: 335}; points[19] = {x: 372, y: 342}; points[20] = {x: 380, y: 318}
  const result = evaluateGesturePose("victory", points, 640, 480)
  assert.equal(result.valid, true)
})

test("recognizes a raised thumb with the long fingers folded", () => {
  const points: HighFive_Point[] = [
    {x: 320, y: 360},
    {x: 300, y: 330}, {x: 300, y: 300}, {x: 310, y: 260}, {x: 320, y: 220},
    {x: 285, y: 300}, {x: 285, y: 280}, {x: 300, y: 295}, {x: 290, y: 310},
    {x: 315, y: 290}, {x: 315, y: 275}, {x: 330, y: 292}, {x: 318, y: 305},
    {x: 345, y: 300}, {x: 345, y: 285}, {x: 360, y: 302}, {x: 348, y: 315},
    {x: 375, y: 315}, {x: 375, y: 300}, {x: 388, y: 316}, {x: 376, y: 327},
  ]
  const result = evaluateGesturePose("thumbs-up", points, 640, 480)
  assert.equal(result.valid, true)
})

test("recognizes a compact thumb-and-index finger heart", () => {
  const points: HighFive_Point[] = [
    {x: 320, y: 360},
    {x: 290, y: 330}, {x: 275, y: 300}, {x: 285, y: 260}, {x: 310, y: 245},
    {x: 285, y: 300}, {x: 275, y: 260}, {x: 295, y: 240}, {x: 320, y: 250},
    {x: 315, y: 290}, {x: 315, y: 275}, {x: 330, y: 292}, {x: 318, y: 305},
    {x: 345, y: 300}, {x: 345, y: 285}, {x: 360, y: 302}, {x: 348, y: 315},
    {x: 375, y: 315}, {x: 375, y: 300}, {x: 388, y: 316}, {x: 376, y: 327},
  ]
  const result = evaluateGesturePose("finger-heart", points, 640, 480)
  assert.equal(result.valid, true)
})
