import { getSession } from "@auth0/nextjs-auth0";
import { ChatSidebar } from "components/ChatSlidebar";
import { Message } from "components/Message";
import clientPromise from "lib/mongodb";
import { ObjectId } from "mongodb";
import Head from "next/head";
import { useRouter } from "next/router";
import { streamReader } from "openai-edge-stream";
import { useEffect, useState } from "react";
import { v4 as uuid } from "uuid";

export default function ChatPage({ chatId, title, messages = [] }) {
  const router = useRouter();
  const [newChatId, setNewChatId] = useState(null);
  const [inputMessage, setInputMessage] = useState("");
  const [messageText, setMessageText] = useState("");
  const [newChatMessage, setNewChatMessage] = useState([]);

  const [fullMessage, setFullMessage] = useState("");

  const [generatingResponse, setGeneratingResponse] = useState(false);

  const [originalChatId, setOriginalChatId] = useState(chatId);

  const routeHasChanged = originalChatId !== chatId;

  // When our route chatId changes, we want to reset our newChatMessage and newChatId states
  useEffect(() => {
    setNewChatMessage([]);
    setNewChatId(null);
  }, [chatId]);

  // Save the newly streamed full message to our chat messages
  useEffect(() => {
    if (!generatingResponse && !routeHasChanged && fullMessage) {
      setNewChatMessage((prev) => [
        ...prev,
        { _id: uuid(), role: "assistant", content: fullMessage },
      ]);
      setFullMessage("");
    }
  }, [fullMessage, generatingResponse, routeHasChanged]);

  // uf we created  a new chat, and the response generation is complete, navigate to the new chat
  useEffect(() => {
    if (newChatId && !generatingResponse) {
      setNewChatId(null);
      router.push(`/chat/${newChatId}`);
    }
  }, [newChatId, generatingResponse, router]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setOriginalChatId(chatId);
    setNewChatMessage((prev) => [
      ...prev,
      { _id: uuid(), role: "user", content: messageText },
    ]);
    setGeneratingResponse(true);
    setMessageText("");

    const response = await fetch("/api/chat/sendMessage", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: messageText,
        chatId: chatId || newChatId,
      }),
    });
    const data = await response.body;
    if (!data) {
      return;
    }
    const reader = data.getReader();
    let content = "";
    
    await streamReader(reader, (message) => {
      if (message.event !== "newChatId") {
        content += message.content;
        setInputMessage((prev) => `${prev} ${message.content}`);
      } else {
        setNewChatId(message.content);
      }
    });
    setGeneratingResponse(false);
    setInputMessage("");
    setFullMessage(content);
  };

  const allMessages = messages
    ? [...messages, ...newChatMessage]
    : newChatMessage;

  return (
    <>
      <Head>
        <title>New chat</title>
      </Head>
      <div className="grid h-screen grid-cols-[256px_1fr]">
        <ChatSidebar chatId={chatId} />
        <div className="flex flex-col overflow-hidden bg-gray-700">
          <div className="flex flex-1 flex-col-reverse space-y-6 overflow-x-hidden overflow-y-scroll p-10 text-white">
            <div className="mb-auto">
              {allMessages.map((message) => (
                <Message
                  key={message._id}
                  role={message.role}
                  content={message.content}
                />
              ))}

              {inputMessage && !routeHasChanged ? (
                <Message role="assistant" content={inputMessage} />
              ) : null}
              {inputMessage && routeHasChanged && (
                <Message
                  role="notice"
                  content="Only one message at a time. Please allow the current response to finish before sending another message on the chats."
                />
              )}
            </div>
          </div>
          <footer className="bg-gray-800 p-10">
            <form onSubmit={handleSubmit}>
              <fieldset className="flex gap-2" disabled={generatingResponse}>
                <textarea
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  className="w-full resize-none rounded-md border border-gray-600 bg-gray-700 p-2 text-white focus:border-emerald-500 focus:bg-gray-600 focus:outline focus:outline-emerald-500"
                  placeholder={!generatingResponse ? "Send a message..." : ""}
                />
                <button type="submit" className="btn">
                  Send
                </button>
              </fieldset>
            </form>
          </footer>
        </div>
      </div>
    </>
  );
}

export const getServerSideProps = async (context) => {
  const chatId = context.params?.chatId?.[0] || null;
  if (chatId) {
    let objectId;
    try {
      objectId = new ObjectId(chatId);
    } catch (e) {
      return {
        redirect: {
          destination: "/chat",
          permanent: false,
        },
      };
    }
    const { user } = await getSession(context.req, context.res);
    const client = await clientPromise;
    const db = client.db("ChattyPete");
    const chat = await db
      .collection("chats")
      .findOne({ _id: objectId, userId: user.sub });
    if (!chat) {
      return {
        redirect: {
          destination: "/chat",
          permanent: false,
        },
      };
    }
    

    return {
      props: {
        chatId,
        title: chat.title,
        messages: chat.messages.map((message) => ({
          ...message,
          _id: uuid(),
        })),
      },
    };
  }

  return {
    props: {},
  };
};
