import { appendFileSync, readFileSync } from "node:fs"
import { Plugin } from "@opencode/plugin"
import {
  injectCompaction,
  injectContext,
  injectSystemRegister,
  matchesTarget,
} from "./weneed.js"

const seed = readFileSync(new URL("./seed.txt", import.meta.url), "utf8")
  .replace(/^\uFEFF/, "")
  .trim()

if (seed.length === 0) {
  throw new Error("opencode-weneed: seed.txt is empty")
}

export default Plugin.define({
  id: "weneed",
  async setup(ctx) {
    const options = ctx.options ?? {}
    if (options.enabled === false) return

    const rules =
      Array.isArray(options.targetRules) && options.targetRules.length > 0
        ? options.targetRules
        : [["deepseek", "flash"]]
    const seedOrientation = options.seedOrientation ?? "example"
    const debugLog =
      typeof options.debugLog === "string" && options.debugLog.length > 0
        ? options.debugLog
        : undefined
    const audit = (kind, event, result) => {
      if (!debugLog) return
      try {
        appendFileSync(
          debugLog,
          `${new Date().toISOString()} ${kind} ${event.model?.providerID ?? "?"}/${event.model?.id ?? "?"} ${result}\n`,
        )
      } catch {
        // Debug logging must never break a model request.
      }
    }

    await ctx.session.hook("context", (event) => {
      if (!matchesTarget(event.model, rules)) return
      const result = injectContext(event, seed, { ...options, seedOrientation })
      if (options.systemRegister !== false) injectSystemRegister(event)
      audit("context", event, result)
    })

    await ctx.session.hook("compaction", (event) => {
      if (!matchesTarget(event.model, rules)) return
      const result = injectCompaction(event)
      audit("compaction", event, result ? "injected" : "skipped")
    })
  },
})
