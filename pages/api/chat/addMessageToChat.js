import { getSession } from "@auth0/nextjs-auth0";
import clientPromise from "lib/mongodb";
import { ObjectId } from "mongodb";

export default async function handler(req, res) {
  try {
    const { user } = await getSession(req, res);

    const client = await clientPromise;
    const db = client.db("ChattyPete");
    const { chatId, role, content } = await req.body;

    let objectId;
    try {
      objectId = new ObjectId(chatId);
    } catch (e) {
      res.status(422).json({ error: "Invalid chat ID" });
      return;
    }

    if (typeof content !== "string" || (role === 'user' && content.trim().length > 200) || (role === 'assistant' && content.trim().length > 100000)) {
      return res
        .status(422)
        .json({
          error: "Message is required and must be less than 200 characters",
        });
    }

    // validate Role
    if (role !== "user" && role !== "assistant") {
      return res.status(422).json({ error: "Role must be either 'user' or 'assistant'" });
    }



    const chat = await db
      .collection("chats")
      .findOneAndUpdate(
        { _id: objectId, userId: user.sub },
        { $push: { messages: { role, content } } },
        { returnDocument: "after" }
      );

    res.status(200).json({
      chat: {
        ...chat.value,

        _id: chat.value._id.toString(),
      },
    });
  } catch (e) {
    res.status(500).json({
      error: "Internal Server Error - When adding a meessage to chat",
    });
  }
}
