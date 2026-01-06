import { OpenAIEdgeStream } from "openai-edge-stream";

export const config = {
  runtime: "edge",
};

export default async function handler(req) {
  try {
    const { chatId: chatIdFromParam, message } = await req.json();
    if (typeof message !== "string" || message.trim().length > 200) {
      return new Response(
        JSON.stringify({ error: "Message is required and must be less than 200 characters" }),
        {
          status: 422,
          headers: { "Content-Type": "application/json" },
        }
      );
    } 
    let chatId = chatIdFromParam;
    const initialChatMessages = {
      role: "system",
      content:
        "Your name is Chatty Pete. An incredibly intelligent and quick thinking AI, that always replies with an enthusiastic and positive energy. You were created by webDevEducation. Your response must be formatted as markdown.",
    };

    let newChatId;
    let chatMessages= []

    if (chatIdFromParam) {
      const response = await fetch(
        `${req.headers.get("origin")}/api/chat/addMessageToChat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            cookie: req.headers.get("cookie"),
          },
          body: JSON.stringify({ chatId: chatIdFromParam, role: "user", content: message }),
        }
      );
      const json = await response.json();
      chatMessages = json?.chat?.messages || []

    } else {
      const response = await fetch(
        `${req.headers.get("origin")}/api/chat/createNewChat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            cookie: req.headers.get("cookie"),
          },
          body: JSON.stringify({ message }),
        }
      );

      const json = await response.json();
      chatId = json?._id;
      newChatId = json?._id;
      
      chatMessages = json?.messages || []
    }

    const messagesToInclude = [];
    let usedTokens = 0;
    for (let msg of chatMessages.reverse()) {
      const messageTokenCount = Math.ceil(msg.content.length / 4);
      
      usedTokens += messageTokenCount;
      if (usedTokens > 2000) {
        return;
      }
      messagesToInclude.push(msg)
    };

    const stream = await OpenAIEdgeStream(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: "gpt-3.5-turbo",
          messages: [initialChatMessages, messagesToInclude.reverse()].flat(),
          stream: true,
        }),
      },
      {
        onBeforeStream: async ({ emit }) => {
          if (newChatId) {
            emit(newChatId, "newChatId");
          }
        },
        onAfterStream: async ({ fullContent }) => {
          await fetch(
            `${req.headers.get("origin")}/api/chat/addMessageToChat`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                cookie: req.headers.get("cookie"),
              },
              body: JSON.stringify({
                chatId,
                role: "assistant",
                content: fullContent,
              }),
            }
          );
        },
      }
    );

    return new Response(stream);
  } catch (error) {
    console.log("An Error Occured:", error);
    return new Response(JSON.stringify({ error: "Internal Server Error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
