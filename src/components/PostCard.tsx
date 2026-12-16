"use client";

import { useState } from "react";

type Post = {
  id: string;
  text: string;
  mood: string;
  comments: string[];
  reactions: {
    heart: number;
    cry: number;
    fire: number;
    hug: number;
    moon: number;
  };
};

type Props = {
  post: Post;
  index: number;
  posts: Post[];
  savePosts: (posts: Post[]) => void;
  deletePost: (id: string) => void;
};

export default function PostCard({
  post,
  index,
  posts,
  savePosts,
  deletePost,
}: Props) {
  const [showComments, setShowComments] = useState(false);
  const [draftComment, setDraftComment] = useState("");

  const addComment = (comment: string) => {
    const trimmed = comment.trim();
    if (!trimmed) return;
    const updated = [...posts];
    updated[index].comments.push(trimmed);
    savePosts(updated);
    setDraftComment("");
  };

  return (
    <div className="bg-white/5 border border-white/10 rounded-3xl p-6">

      <div className="flex justify-between items-start">

        <div>

          <span className="text-purple-400 text-sm">
            {post.mood}
          </span>

          <p className="text-lg mt-3">
            {post.text}
          </p>

        </div>

        <button
          onClick={() => deletePost(post.id)}
          className="text-red-400 hover:text-red-300"
        >
          🗑️
        </button>

      </div>

      <span className="text-white/40 text-sm block mt-4">
        anonymous vibe
      </span>

      <div className="flex gap-4 mt-5 flex-wrap">

        <button
          onClick={() => {
            const updated = [...posts];
            updated[index].reactions.heart++;
            savePosts(updated);
          }}
        >
          ❤️ {post.reactions.heart}
        </button>

        <button
          onClick={() => {
            const updated = [...posts];
            updated[index].reactions.cry++;
            savePosts(updated);
          }}
        >
          😭 {post.reactions.cry}
        </button>

        <button
          onClick={() => {
            const updated = [...posts];
            updated[index].reactions.fire++;
            savePosts(updated);
          }}
        >
          🔥 {post.reactions.fire}
        </button>

        <button
          onClick={() => {
            const updated = [...posts];
            updated[index].reactions.hug++;
            savePosts(updated);
          }}
        >
          🫂 {post.reactions.hug}
        </button>

        <button
          onClick={() => {
            const updated = [...posts];
            updated[index].reactions.moon++;
            savePosts(updated);
          }}
        >
          🌙 {post.reactions.moon}
        </button>

      </div>

      <button
        onClick={() => setShowComments(!showComments)}
        className="mt-5 text-purple-400 hover:text-purple-300"
      >
        💬 {post.comments.length} Comments
      </button>

      {showComments && (
        <div className="mt-4 border-t border-white/10 pt-4 space-y-3">
          {post.comments.map((c, idx) => (
            <div key={idx} className="bg-white/5 rounded-xl p-3 text-sm">
              {c}
            </div>
          ))}
          <div className="flex gap-2">
            <input
              value={draftComment}
              onChange={(e) => setDraftComment(e.target.value)}
              placeholder="Write a comment..."
              className="flex-1 bg-black/30 border border-white/10 rounded-xl px-4 py-2"
            />
            <button
              onClick={() => addComment(draftComment)}
              className="bg-purple-500 hover:bg-purple-400 px-4 py-2 rounded-xl"
            >
              Send
            </button>
          </div>
        </div>
      )}

    </div>
  );
}