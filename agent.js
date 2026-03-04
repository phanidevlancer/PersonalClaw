import OpenAI from 'openai'
import { execSync } from 'node:child_process'
import { z } from 'zod'
import { zodTextFormat } from 'openai/helpers/zod.mjs'
import dotenv from 'dotenv'

dotenv.config()
const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

function executeCommand(cmd) {
    return execSync(cmd).toString()
}

const builtInTools = { executeCommand }
const builtInToolDescriptions =
    '- executeCommand(command : String) : Runs any shell command and returns the output'

const responseSchema = z.object({
    type: z.enum(['tool_call', 'text']),
    finalOutput: z.boolean(),
    text_output: z.string().optional().nullable(),
    tool_call: z.object({
        tool_name: z.string(),
        params: z.array(z.string())
    }).optional().nullable()
})


export async function run(userMessage, extraTools = {}) {
    // Build the system prompt - list every tool the AI can use
    const extraToolDescriptions = Object.values(extraTools)
        .map(t => `- ${t.description}`)
        .join('\n')
    const systemPrompt = `
You are an AI assistant that controls the user's machine.
Analyse the request and use the available tools to complete it.
Available tools:
${builtInToolDescriptions}
${extraToolDescriptions}
`.trim()
    // Merge built-in tools with any extra tools passed in
    const allTools = {
        ...builtInTools,
        ...Object.fromEntries(
            Object.entries(extraTools).map(([name, { fn }]) => [name, fn])
        )
    }
    const messages = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage }
    ]
    // Keep looping until the AI gives a final answer
    while (true) {
        const response = await client.responses.parse({
            model: 'gpt-4.1',
            text: { format: zodTextFormat(responseSchema, "output") },
            input: messages
        })
        const output = response.output_parsed
        messages.push({ role: 'assistant', content: response.output_text })
        // If the AI wants to call a tool - run it and feed the result back
        if (output.type === "tool_call" && output.tool_call) {
            const { tool_name, params } = output.tool_call
            console.log(`Calling tool: ${tool_name}`)
            try {
                const result = await allTools[tool_name](...params)
                messages.push({
                    role: 'developer',
                    content: JSON.stringify({ tool_name, params, result })
                })
            } catch (error) {
                messages.push({
                    role: 'developer',
                    content: JSON.stringify({ tool_name, params, error: error.message })
                })
            }
        }
        if (output.finalOutput) return messages
    }
}