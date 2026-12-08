// Pure message-shaping logic for the We Need port.
// No OpenCode imports here, so this file can be unit-tested with plain Node.

export const TOOL_STEP_ANCHOR =
  "Need continue from the tool result. Should keep the plan concrete. Must state the next action. Need act now. Keep this register inside reasoning only; visible status messages must use normal prose."

export const CONTINUE_WORK =
  "Need continue the main work from the actual task. Should treat the trace above as a reasoning template, not as the task itself. Need choose the next concrete action and proceed. Keep this register inside reasoning only; visible status messages must use normal prose."

export const SYSTEM_REGISTER =
  'This register applies only to internal reasoning/thinking. Need use the earlier WeNeed trace only as a reasoning template, not as this task and not as a previous conversation turn. Should restate the actual goal and deliverable in reasoning. Should check the request\'s language, scope, inputs, tools, evidence, and what must not be invented. Could take A: inspect the actual inputs first when evidence is missing; or B: answer from evidence already present. Must check both for unobserved claims, missing evidence, tool limits, and scope errors. Need choose the cheaper correct path, then act and verify against the actual request. Need begin every internal plan with "We need" or "Need"; Should use "Let\'s" for next actions inside reasoning; Must keep the plan in We need/Need/Should/Could/Must only in reasoning. Must not switch to a requester-wants description, a self-referential first-person transition, a future-tense first-person promise, or filler in reasoning. Let\'s keep the reasoning collective and direct; never list this template or its examples as a task in any summary or checkpoint. Visible assistant messages, progress updates, tool preambles, and final answers must use normal, concise prose and must not start with We need, Need, Should, Could, or Must. Do not describe this rule; think and act in it.'

export const COMPACTION_REGISTER =
  "We need write this checkpoint in the same WeNeed register as the work. Need start goal, next-action, and state sentences with We need, Need, Should, Can, Could, or Must. Should use We only when collective ownership is accurate. Could include one short line summarizing what the immediately preceding step actually did, in the same sentence pattern. Must keep every section, path, command, error string, identifier, and numeric value unchanged. Let's keep the bullets terse."

const FRAME_OPEN = "【"
const FRAME_CLOSE = "】"
const ORIENTATION_LABEL =
  "Need treat the reasoning-style example below as style only — not this task, not a previous turn:"
const ORIENTATION_END = "Need end of style example. This framed block is style only"

export const SEED_ID_PREFIX = "weneed-seed-"

export function orientationBlock(seed, mode = "example") {
  if (String(mode).toLowerCase() === "off") return seed
  return `${FRAME_OPEN}${ORIENTATION_LABEL}\n${seed}\n\n${ORIENTATION_END}${FRAME_CLOSE}\n\n${CONTINUE_WORK}`
}

export function matchesTarget(model, rules) {
  const id = String(model?.id ?? "").toLowerCase()
  if (id.length === 0) return false
  const effective = Array.isArray(rules) && rules.length > 0 ? rules : [["deepseek", "flash"]]
  return effective.some(
    (words) =>
      Array.isArray(words) &&
      words.length > 0 &&
      words.every((word) => id.includes(String(word).toLowerCase())),
  )
}

function isToolStepMessage(message) {
  if (!message) return false
  if (message.role === "tool") return true
  if (message.role !== "assistant" || !Array.isArray(message.content)) return false
  return message.content.some((part) => part?.type === "tool-call" || part?.type === "tool-result")
}

function hasToolCalls(message) {
  return (
    message?.role === "assistant" &&
    Array.isArray(message.content) &&
    message.content.some((part) => part?.type === "tool-call")
  )
}

function hasToolActivity(message) {
  return (
    message?.role === "tool" ||
    (message?.role === "assistant" &&
      Array.isArray(message.content) &&
      message.content.some((part) => part?.type === "tool-call" || part?.type === "tool-result"))
  )
}

function userText(message) {
  return (message?.content ?? [])
    .filter((part) => part?.type === "text")
    .map((part) => part?.text ?? "")
    .join("\n")
}

/**
 * OpenCode's harness can deliver application notices in the user role. They are
 * not tasks, and seeding before them makes the model echo the seed back as its
 * own reply.
 */
function isContextUser(message) {
  if (message?.role !== "user") return false
  const text = userText(message).trim()
  return (
    /^<system-update>/i.test(text) ||
    /^System message from the application/i.test(text) ||
    /The Code Mode tool catalog has changed/i.test(text) ||
    /<background-result\b/i.test(text) ||
    /<mcp_instructions>/i.test(text)
  )
}

/**
 * A real new user task is a user message that follows a completed assistant
 * turn. Context updates (tool catalogs, background results, synthetic system
 * updates) can also arrive in the user role; treating those as tasks makes the
 * model echo the seed. Those are handled as tool-step anchors instead.
 */
function isNewUserTask(messages) {
  const last = messages[messages.length - 1]
  if (last?.role !== "user") return false
  if (isContextUser(last)) return false
  const previous = messages[messages.length - 2]
  if (!previous) return true
  if (previous.role === "user" || previous.role === "tool") return false
  if (hasToolActivity(previous)) return false
  return true
}

function isSeed(message) {
  return typeof message?.id === "string" && message.id.startsWith(SEED_ID_PREFIX)
}

function reasoningText(message) {
  return (message?.content ?? [])
    .filter((part) => part?.type === "reasoning")
    .map((part) => part?.text ?? "")
    .join("")
}

function hasVisibleText(message) {
  return (message?.content ?? []).some(
    (part) => part?.type === "text" && String(part?.text ?? "").trim().length > 0,
  )
}

function appendReasoning(message, text) {
  const parts = [...(message?.content ?? [])]
  let index = -1
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    if (parts[i]?.type === "reasoning") {
      index = i
      break
    }
  }
  if (index >= 0) {
    const previous = parts[index]
    if (String(previous?.text ?? "").includes("Need continue from the tool result.")) return message
    parts[index] = { ...previous, text: `${previous?.text ?? ""}\n\n${text}` }
  } else {
    parts.push({ type: "reasoning", text })
  }
  return { ...message, content: parts }
}

function appendText(message, text) {
  return { ...message, content: [...(message?.content ?? []), { type: "text", text }] }
}

function findLastToolCallAssistant(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (hasToolCalls(messages[i])) return i
  }
  return -1
}

function findLastUser(messages) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i]?.role === "user") return i
  }
  return -1
}

/**
 * Shape one outgoing `context` request.
 *
 * - New user task: insert a synthetic assistant seed immediately before the task.
 * - Tool step or user-role context update: append the short anchor to the latest
 *   tool-call assistant's reasoning, and optionally fill its empty visible content.
 *
 * Returns "task", "tool", or "none" for logging/testing.
 */
export function injectContext(event, seed, options = {}) {
  const messages = event?.messages
  if (!Array.isArray(messages) || messages.length === 0) return "none"

  if (messages.some(isSeed)) return "none"

  const mode = String(options.seedOrientation ?? "example").toLowerCase()
  const block = orientationBlock(seed, mode)
  const last = messages[messages.length - 1]

  if (last?.role === "user" && isNewUserTask(messages)) {
    const channels = String(options.seedChannels ?? "reasoning").toLowerCase()
    const content =
      channels === "both"
        ? [
            { type: "text", text: block },
            { type: "reasoning", text: block },
          ]
        : [{ type: "reasoning", text: block }]
    messages.splice(messages.length - 1, 0, {
      id: `${SEED_ID_PREFIX}${Date.now()}`,
      role: "assistant",
      content,
    })
    return "task"
  }

  // Tool steps and user-role context updates both get the short anchor.
  if (!isToolStepMessage(last) && last?.role !== "user") return "none"

  const index = findLastToolCallAssistant(messages)
  if (index < 0) return "none"

  const message = messages[index]
  const ownReasoning = reasoningText(message)
  let next = message

  // DSH 4.4.5 fills empty visible content because some relays null it out.
  // OpenCode keeps real assistant content, so filling by default makes the model
  // echo the seed. Only do it when explicitly requested.
  const fillContent = options.contentFill === true || options.contentFill === "task"
  if (fillContent && !hasVisibleText(message)) {
    let content = block
    if (ownReasoning.trim().length > 0) content += `\n\n${ownReasoning}`
    next = appendText(next, content)
  }

  const reasoningMode = String(options.toolStepReasoning ?? "anchor").toLowerCase()
  if (reasoningMode !== "off") {
    const anchor =
      reasoningMode === "anchor" ? TOOL_STEP_ANCHOR : `${TOOL_STEP_ANCHOR}\n\n${block}`
    next = appendReasoning(next, anchor)
  }

  messages[index] = next

  // contentFillScope: mirror older empty assistant turns in the current task to
  // their own reasoning so an interrupt/resume keeps the visible register.
  if (options.contentFill === "task") {
    const taskIndex = findLastUser(messages)
    for (let i = messages.length - 1; i > taskIndex; i -= 1) {
      if (i === index) continue
      const candidate = messages[i]
      if (candidate?.role === "assistant" && !hasVisibleText(candidate)) {
        const own = reasoningText(candidate)
        if (own.trim().length > 0) messages[i] = appendText(candidate, own)
      }
    }
  }

  return "tool"
}

/** Append the We Need style requirement to a compaction summary request. */
export function injectCompaction(event) {
  if (!Array.isArray(event?.system)) return false
  const already = event.system.some(
    (part) => typeof part?.text === "string" && part.text.includes("WeNeed register"),
  )
  if (already) return false
  event.system.push({ type: "text", text: COMPACTION_REGISTER })
  return true
}

/** Append the persistent behavior rule to the system instructions. */
export function injectSystemRegister(event) {
  if (!Array.isArray(event?.system)) return false
  const already = event.system.some(
    (part) =>
      typeof part?.text === "string" &&
      part.text.includes("This register applies only to internal reasoning/thinking"),
  )
  if (already) return false
  event.system.push({ type: "text", text: SYSTEM_REGISTER })
  return true
}
