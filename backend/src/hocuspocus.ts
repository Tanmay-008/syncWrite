import { Hocuspocus } from "@hocuspocus/server";
import { Logger } from "@hocuspocus/extension-logger";
import { Database } from "@hocuspocus/extension-database";
import { Document } from "./model/document.model";
import { ApiError } from "./utils/ApiError";
import { getChildLogger } from "./utils/logger";

const logger = getChildLogger("Hocuspocus");

export const hocuspocus = new Hocuspocus({
    extensions: [
        new Logger({
            onChange: false,
            log: (message) => {
                logger.info(message);
            },
        }),
        new Database({
            fetch: async ({ documentName: docId }) => {
                logger.info(`Fetching document state from DB for: ${docId}`);

                const doc = await Document.findById(docId);

                if (doc?.crdtState) {
                    logger.info(`Found existing state for: ${docId}`);
                    return new Uint8Array(doc.crdtState);
                }

                logger.info(`No existing state found for: ${docId}`);
                return null;
            },
            store: async ({ documentName: docId, state, lastContext }) => {
                logger.info(`Saving state for room: ${docId} by User: ${lastContext?.user_id}`);

                await Document.findByIdAndUpdate(
                    docId,
                    { crdtState: Buffer.from(state) },
                    { upsert: false }
                );

                logger.info(`State saved successfully for: ${docId}`);
            },
        }),
    ],
    debounce: 15000,

    async onAuthenticate(data) {
        const userId = data.context?.user_id;
        if (!userId) {
            throw new ApiError(401, "UNAUTHORIZED:User unauthorized in document room");
        }

        const docId = data.documentName;
        let doc = null;
        try {
            doc = await Document.findById(docId);
        } catch (err: any) {
            logger.error(`Error querying document ${docId}: ${err?.message}`);
        }

        if (!doc) {
            logger.warn(`Document ${docId} not found in DB for user ${userId}`);
            throw new ApiError(404, "NOT_FOUND:Document not found");
        }

        const isAuthor = doc.authorId?.toString() === userId?.toString();
        const isCollaborator =
            doc.collaborators?.some((c: any) => c?.toString() === userId?.toString()) ?? false;

        if (!isAuthor && !isCollaborator) {
            logger.warn(`User ${userId} denied access to document: ${docId}`);
            throw new ApiError(403, "ACCESS_DENIED:Request permission from the author");
        }

        return {
            user_id: userId,
            isAuthor,
        };
    },
});