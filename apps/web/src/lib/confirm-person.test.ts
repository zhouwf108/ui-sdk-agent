import { beforeEach, expect, test } from "vitest"
import {
  answerPerson,
  askPerson,
  asking,
  resetPerson,
  setConfirmHost,
} from "./confirm-person"

const pending = {
  sentence: "将新增一名用户并写入列表",
  component: "创建用户",
  action: "press",
}

beforeEach(() => {
  resetPerson()
  setConfirmHost(true)
})

test("resolves with the person's answer", async () => {
  const answer = askPerson(pending)
  expect(asking.value?.sentence).toBe(pending.sentence)

  answerPerson(true)

  expect(await answer).toBe(true)
  expect(asking.value).toBeNull()
})

test("a refusal resolves false", async () => {
  const answer = askPerson(pending)
  answerPerson(false)

  expect(await answer).toBe(false)
  expect(asking.value).toBeNull()
})

test("aborting the caller's signal closes the prompt and refuses", async () => {
  const controller = new AbortController()
  const answer = askPerson(pending, controller.signal)

  controller.abort()

  expect(await answer).toBe(false)
  expect(asking.value).toBeNull()
  // 关掉之后再点也没人接了
  answerPerson(true)
  expect(asking.value).toBeNull()
})

test("with no host mounted nothing can be answered, so it refuses", async () => {
  setConfirmHost(false)

  expect(await askPerson(pending)).toBe(false)
  expect(asking.value).toBeNull()
})

test("a second question while one waits is refused, not queued", async () => {
  const first = askPerson(pending)
  expect(await askPerson({ ...pending, sentence: "另一件事" })).toBe(false)
  expect(asking.value?.sentence).toBe(pending.sentence)

  answerPerson(true)
  expect(await first).toBe(true)
})

test("a host that disappears refuses instead of leaving the caller hanging", async () => {
  const answer = askPerson(pending)
  expect(asking.value).not.toBeNull()

  // 框被卸载时如果只清 asking、不收尾，调用方会一直等到自己超时。
  setConfirmHost(false)

  expect(await answer).toBe(false)
  expect(asking.value).toBeNull()
})
