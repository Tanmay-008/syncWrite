import { useMemo, useEffect, useState, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TextStyle, FontSize } from "@tiptap/extension-text-style";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import {
    useHocuspocusProvider,
    useHocuspocusConnectionStatus,
    useHocuspocusSyncStatus,
    useHocuspocusAwareness,
} from "@hocuspocus/provider-react";
import { EditorHeader } from "@/components/editor/EditorHeader";
import { EditorToolbar } from "@/components/editor/EditorToolbar";
import { EditorCanvas } from "@/components/editor/EditorCanvas";
import { AISidebar } from "@/components/ai/AISidebar";
import { AIBubbleMenu } from "@/components/ai/AIBubbleMenu";
import { useAIBot } from "@/hooks/useAIBot";
import type { AISelectionRange } from "@/types/ai";
import type { ConnectionStatus } from "@/components/editor/ConnectionBadge";
import type { Collaborator } from "@/components/editor/CollaboratorAvatars";
import { getUserColor } from "@/utils/userSession";
import { AuthorHighlight } from "@/extensions/AuthorHighlight";
import { useAuthStore } from "@/store/useAuthStore";

interface SyncWriteEditorProps {
    docId: string;
    userName?: string;
    userColor?: string;
}

export function SyncWriteEditor({
    docId,
    userName: propUserName,
    userColor: propUserColor,
}: SyncWriteEditorProps) {
    const navigate = useNavigate();
    const location = useLocation();
    const storeUser = useAuthStore((state) => state.user);
    const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

    useEffect(() => {
        if (!isAuthenticated || !storeUser) {
            navigate("/signin", { replace: true, state: { from: location } });
        }
    }, [isAuthenticated, storeUser, navigate, location]);

    const userSession = useMemo(() => {
        const userName = propUserName || storeUser?.userName || "User";
        return {
            id: (storeUser as any)?.userId || storeUser?.id || "user",
            name: userName,
            color: propUserColor || getUserColor(userName),
        };
    }, [storeUser, propUserName, propUserColor]);

    const provider = useHocuspocusProvider();
    const status = useHocuspocusConnectionStatus();
    const isSynced = useHocuspocusSyncStatus();
    const users = useHocuspocusAwareness();

    const ydoc = provider ? provider.document : null;

    useEffect(() => {
        if (provider?.awareness) {
            provider.awareness.setLocalStateField("user", {
                id: userSession.id,
                name: userSession.name,
                color: userSession.color,
            });
        }
    }, [provider, userSession.id, userSession.name, userSession.color]);

    const editor = useEditor(
        {
            extensions: [
                StarterKit.configure({
                    heading: {
                        levels: [1, 2, 3],
                    },
                    undoRedo: false,
                }),
                TextStyle,
                FontSize,
                AuthorHighlight.configure({
                    authorId: userSession.id,
                    authorName: userSession.name,
                    authorColor: userSession.color,
                }),
                ...(ydoc ? [Collaboration.configure({ document: ydoc })] : []),
                ...(provider
                    ? [
                        CollaborationCaret.configure({
                            provider,
                            user: { name: userSession.name, color: userSession.color },
                        }),
                    ]
                    : []),
            ],
            editorProps: {
                attributes: {
                    class:
                        "w-full focus:outline-none min-h-[60vh] text-base leading-relaxed text-slate-800",
                    style: "font-family: 'Geist Variable', sans-serif",
                    spellcheck: "false",
                    "data-gramm": "false",
                    "data-gramm_editor": "false",
                    "data-enable-grammarly": "false",
                },
            },
        },
        [ydoc, provider]
    );

    const {
        messages,
        isStreaming,
        sendMessage,
        cancelStream,
        updateEditStatus,
        clearMessages,
    } = useAIBot();

    const [isAISidebarOpen, setIsAISidebarOpen] = useState(false);
    const [attachedSelection, setAttachedSelection] = useState<{
        text: string;
        range: AISelectionRange;
    } | null>(null);

    const handleAskFromSelection = useCallback(
        (text: string, range: AISelectionRange) => {
            setAttachedSelection({ text, range });
            setIsAISidebarOpen(true);
        },
        []
    );

    const handleToggleAI = useCallback(() => {
        setIsAISidebarOpen((prev) => {
            const next = !prev;
            if (next && editor && !editor.isDestroyed) {
                const { from, to, empty } = editor.state.selection;
                if (!empty && from !== to) {
                    const selected = editor.state.doc.textBetween(from, to, " ").trim();
                    if (selected) {
                        setAttachedSelection({ text: selected, range: { from, to } });
                    }
                }
            }
            return next;
        });
    }, [editor]);

    if (!provider || !ydoc) {
        return (
            <div className="flex h-screen items-center justify-center text-slate-400">
                Connecting to room...
            </div>
        );
    }

    const connectionStatus: ConnectionStatus =
        status === "disconnected"
            ? "offline"
            : status === "connecting" || !isSynced
                ? "syncing"
                : "connected";

    const localClientId = provider.awareness?.clientID;

    const collaborators: Collaborator[] = users
        .filter((u) => u.clientId !== localClientId)
        .map((u) => {
            const rawUser = (u as any).user || {};
            const name = rawUser.name || (u as any).name || "Collaborator";
            const color = rawUser.color || (u as any).color || getUserColor(name);
            return {
                id: String(u.clientId),
                name,
                color,
                isOnline: true,
            };
        });

    return (
        <div className="flex h-screen flex-col bg-white">
            <EditorHeader
                docId={docId}
                status={connectionStatus}
                collaborators={collaborators}
                currentUser={{ name: userSession.name, color: userSession.color }}
            />
            <EditorToolbar
                editor={editor}
                isAIOpen={isAISidebarOpen}
                onToggleAI={handleToggleAI}
            />
            <div className="flex flex-1 overflow-hidden">
                <div className="relative flex-1 overflow-y-auto">
                    <AIBubbleMenu editor={editor} onAskAI={handleAskFromSelection} />
                    <EditorCanvas editor={editor} />
                </div>
                <AISidebar
                    isOpen={isAISidebarOpen}
                    onClose={() => setIsAISidebarOpen(false)}
                    documentId={docId}
                    editor={editor}
                    messages={messages}
                    isStreaming={isStreaming}
                    sendMessage={sendMessage}
                    cancelStream={cancelStream}
                    updateEditStatus={updateEditStatus}
                    clearMessages={clearMessages}
                    attachedSelection={attachedSelection}
                    onClearSelection={() => setAttachedSelection(null)}
                />
            </div>
        </div>
    );
}