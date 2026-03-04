import TelegramBot from 'node-telegram-bot-api'
import { createReadStream } from 'fs'
import dotenv from 'dotenv'
import { run } from './agent.js'

dotenv.config()
const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN, { polling: true })


const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif']
function makeSendFileTool(bot, chatId) {
    return {
        description: 'sendFile(filePath : String) : Sends a file to the user on Telegram',
        fn: async (filePath) => {
            filePath = filePath.trim()
            const ext = filePath.slice(filePath.lastIndexOf(".")).toLowerCase()
            const stream = createReadStream(filePath)
            if (IMAGE_EXTENSIONS.includes(ext)) {
                await bot.sendPhoto(chatId, stream)
            } else {
                await bot.sendDocument(chatId, stream)
            }
            return `File sent: ${filePath}`
        }
    }
}

bot.on('message', async (msg) => {

    const chatId = msg.chat.id
    const text   = msg.text

    console.log("text" ,text)
    if (!text) return

    const tools = {
        sendFile: makeSendFileTool(bot, chatId)
    }

    try {

        const messages = await run(text, tools)

        // Get the final text reply and send it back
        const lastMessage = messages.filter(m => m.role === 'assistant').pop()

        if (lastMessage) {

            const parsed = JSON.parse(lastMessage.content)

            if (parsed.text_output)
                await bot.sendMessage(chatId, parsed.text_output)
        }

    } catch (error) {

        await bot.sendMessage(chatId, `Error: ${error.message}`)

    }

})

console.log('Bot is running...')