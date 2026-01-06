import { getSession } from "@auth0/nextjs-auth0";
import clientPromise from "lib/mongodb";

export default async function handler(req, res) {
  try {
    const { user } = await getSession(req, res);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { message } = await req.body;

     if (typeof message !== "string" || message.trim().length > 200) {
      return res.status(422).json(
        { error: "Message is required and must be less than 200 characters" }
      );
    } 
    

    const newUserMessage = {
      role: "user",
      content: message,
    };
    const client = await clientPromise;
    const db = client.db("ChattyPete");
    const chats = await db.collection("chats").insertOne({
      userId: user.sub,
      messages: [newUserMessage],
      title: message,
      createdAt: new Date(),
    });
    // client.close();
    return res.status(200).json({ _id: chats.insertedId.toString(), messages:[newUserMessage], title: message });
  } catch (error) {
    console.log("An Error Occured:", error);
    return res.status(500).json({ message: "Internal Server Error - An error occured when creating a new chat." });
  }
}
