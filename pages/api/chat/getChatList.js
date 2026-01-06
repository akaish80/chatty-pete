import { getSession } from "@auth0/nextjs-auth0";
import clientPromise from "lib/mongodb";

export default async function handler(req, res) {
  try {
    const { user } = await getSession(req, res);
    const client = await clientPromise;
    const db = client.db("ChattyPete");
    const chats = await db
      .collection("chats")
      .find({ userId: user.sub }, { projection: { _id: 1, title: 1 } })
      .sort({ _id: -1 })
      .toArray();
    // client.close();
    return res.status(200).json({chats});
  } catch (error) {
    console.log("An Error Occured:", error);
    return res
      .status(500)
      .json({
        message:
          "Internal Server Error - An error occured when fetching the chat list.",
      });
  }
}
