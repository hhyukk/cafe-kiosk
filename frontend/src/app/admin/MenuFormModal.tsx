"use client";

import React, { useEffect, useId, useState } from "react";
import type { ActionResult, MenuFormValues } from "@/app/admin/menus";

// 업로드 라우트의 MAX_IMAGE_BYTES 와 같아야 한다. 고를 때 먼저 막아 큰 본문을 보내지 않는다
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// 고른 파일을 올리기 전에 본다. 걸리면 그 문장을, 괜찮으면 빈 문자열을 돌려준다. 업로드 BFF 와 백엔드가
// 같은 판정을 한 번 더 한다.
function imageProblem(file: File): string {
  if (!file.type.startsWith("image/")) {
    return "이미지 파일만 업로드 가능합니다";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "파일 크기는 5MB를 초과할 수 없습니다";
  }
  return "";
}

type MenuFormModalProps = {
  title: string;
  submitLabel: string;
  initial: MenuFormValues;
  // 무엇을 어디로 보내는지는 이 함수가 정한다. 창은 칸과 이미지 고르기와 실패 문장만 맡는다
  save: (values: MenuFormValues, file: File | null) => Promise<ActionResult>;
  onSaved: (message: string) => void;
  onClose: () => void;
};

// 메뉴를 저장하는 폼 창이다. 저장이 성공하면 onSaved 로 문장을 넘기고, 실패하면 BFF 가 준 문장을 창 안에
// 띄운다. 칸에 적은 값이 남아 있어 고쳐서 다시 누를 수 있다.
export default function MenuFormModal({
  title,
  submitLabel,
  initial,
  save,
  onSaved,
  onClose,
}: MenuFormModalProps) {
  const titleId = useId();
  const [values, setValues] = useState(initial);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  // 파일 칸은 값을 쥐지 않는 입력이라 상태를 비워도 칸에는 고른 파일이 그대로 보인다. 그러면 칸에는
  // 거절된 파일이 남았는데 저장은 이미지 없이 되거나 앞서 고른 파일로 된다. 키를 바꿔 칸을 새로 그려
  // 상태와 칸을 함께 비운다. 이미지 취소 버튼처럼 이벤트가 칸에서 오지 않는 자리도 같은 방법을 쓴다.
  const [fileInputKey, setFileInputKey] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 미리보기 주소는 브라우저가 고른 파일을 쥐고 있는 blob 이다. 바뀌거나 창이 닫히면 놓아준다.
  // FileReader 로 읽지 않는 것은 읽기가 비동기라, 파일을 잇달아 고르면 앞 파일의 결과가 늦게 와서
  // 미리보기를 덮을 수 있어서다.
  useEffect(() => {
    if (preview === "") return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
  };

  const clearFile = () => {
    setFile(null);
    setPreview("");
    setFileInputKey((key) => key + 1);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (picked === undefined) {
      // 고르기 창을 그냥 닫으면 브라우저에 따라 칸이 비워진다. 칸과 상태가 갈리지 않게 상태도 비운다
      setFile(null);
      setPreview("");
      return;
    }
    const problem = imageProblem(picked);
    if (problem !== "") {
      setErrorMessage(problem);
      clearFile();
      return;
    }
    setErrorMessage("");
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage("");
    const result = await save(values, file);
    if (result.ok) {
      // 부르는 쪽이 이 창을 닫는다. 닫히기 전에 다시 누르지 않게 제출 중 상태를 풀지 않는다
      onSaved(result.message);
      return;
    }
    setErrorMessage(result.message);
    setIsSubmitting(false);
  };

  // noValidate 로 브라우저의 입력 검사를 끈다. 빈 값과 가격 범위는 BFF 가 판정하고 백엔드 Menu 와 같은
  // 범위의 문장을 준다. required 나 min, max 를 더하면 같은 판정이 세 곳이 되고, 문장은 브라우저 언어를
  // 따라간다. 로그인 폼과 같은 판단이다.
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={isSubmitting ? undefined : onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 id={titleId} className="text-xl font-semibold text-slate-800">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="닫기"
            className="text-slate-400 transition hover:text-slate-600 disabled:cursor-not-allowed"
          >
            <svg
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-sm font-medium text-slate-700">분류</span>
            <input
              type="text"
              name="category"
              value={values.category}
              onChange={handleChange}
              disabled={isSubmitting}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-slate-800 outline-none ring-emerald-500/60 transition focus:ring"
              placeholder="분류를 입력하세요"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium text-slate-700">제품명</span>
            <input
              type="text"
              name="menu_name"
              value={values.menu_name}
              onChange={handleChange}
              disabled={isSubmitting}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-slate-800 outline-none ring-emerald-500/60 transition focus:ring"
              placeholder="제품명을 입력하세요"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-medium text-slate-700">가격</span>
            <input
              type="number"
              name="price"
              value={values.price}
              onChange={handleChange}
              disabled={isSubmitting}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-slate-800 outline-none ring-emerald-500/60 transition focus:ring"
              placeholder="0"
            />
          </label>

          <div className="space-y-2">
            <span className="text-sm font-medium text-slate-700">이미지</span>
            <div className="flex items-center gap-2">
              <input
                key={fileInputKey}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                disabled={isSubmitting}
                className="flex-1 text-sm text-slate-600 file:mr-4 file:rounded-md file:border-0 file:bg-emerald-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-emerald-700 hover:file:bg-emerald-100"
              />
              {file !== null && (
                <button
                  type="button"
                  onClick={clearFile}
                  disabled={isSubmitting}
                  className="rounded-md border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
                >
                  취소
                </button>
              )}
            </div>
            {preview !== "" && (
              <img
                src={preview}
                alt="미리보기"
                className="h-32 w-32 rounded-md border border-slate-200 object-cover"
              />
            )}
          </div>

          {errorMessage !== "" && (
            <p role="alert" className="text-sm text-rose-600">
              {errorMessage}
            </p>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? "저장 중..." : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
