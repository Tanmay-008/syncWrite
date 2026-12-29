import * as cheerio from "cheerio";
import { hocuspocus } from "../hocuspocus";

const BLOCK_TAGS = new Set([
    "paragraph",
    "heading",
    "bulletList",
    "orderedList",
    "listItem",
    "blockquote",
    "codeBlock",
]);

const UNWRAP_SELECTOR = "authorHighlight, textStyle";

const parseRawXml = (rawXmlString: string): string => {
    if (!rawXmlString.trim()) {
        return "";
    }

    const $ = cheerio.load(rawXmlString, { xmlMode: true });

    while ($(UNWRAP_SELECTOR).length > 0) {
        $(UNWRAP_SELECTOR).each((_, el) => {
            $(el).replaceWith($(el).contents());
        });
    }

    let blockCounter = 1;

    $("*").each((_, el) => {
        const elem = $(el);
        const tagName = (el as any).tagName || "";
        const attrs = (el as any).attribs || {};

        for (const attr of Object.keys(attrs)) {
            if (!(tagName === "heading" && attr === "level")) {
                elem.removeAttr(attr);
            }
        }

        if (BLOCK_TAGS.has(tagName)) {
            elem.attr("id", `b${blockCounter++}`);
        }
    });

    return $.xml().trim();
};

export const xmlParser = async (documentId: string): Promise<string> => {
    const liveDoc = hocuspocus.documents.get(documentId);

    if (liveDoc) {
        const rawXmlString = liveDoc.getXmlFragment("default").toString();
        return parseRawXml(rawXmlString);
    }

    const directConnection = await hocuspocus.openDirectConnection(documentId);
    try {
        const rawXmlString =
            directConnection.document?.getXmlFragment("default").toString() ?? "";
        return parseRawXml(rawXmlString);
    } finally {
        await directConnection.disconnect();
    }
};