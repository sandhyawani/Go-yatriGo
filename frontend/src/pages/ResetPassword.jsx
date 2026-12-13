                <label
                htmlFor="confirm-password"
                className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">

                  Confirm Password
                </label>
                <div className="relative group">
                  <Lock
                  className={`absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors ${errors.confirm ? "text-red-500" : "text-text-muted group-focus-within:text-brand-500"}`} />

                  <motion.input
                  whileFocus={{ scale: 1.01 }}
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Repeat your new password" disabled={loading}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    clearError("confirm");
                  }}
                  aria-invalid={!!errors.confirm}
                  aria-describedby={
                  errors.confirm ? "confirm-error" : undefined}

                  className={`w-full pl-11 pr-12 py-2 bg-slate-50 border ${
                  errors.confirm ?
                  "border-red-300 focus:border-red-400 focus:ring-red-400/20" :
                  confirmPassword && confirmPassword === password ?
                  "border-emerald-300 focus:border-emerald-400 focus:ring-emerald-400/20" :
                  "border-slate-200 focus:border-brand-500 focus:ring-brand-500/20"
                  } rounded-2xl text-text-primary font-bold outline-none focus:bg-white focus:ring-4 transition-all text-sm placeholder:text-text-muted shadow-sm`} />

                  <button
                  type="button"
                  onClick={() => setShowConfirmPassword((p) => !p)}
                  aria-label={
                  showConfirmPassword ?
                  "Hide confirm password" :
                  "Show confirm password"}

                  className="absolute right-4 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-secondary transition-colors p-1">

                    {showConfirmPassword ?
                    <EyeOff className="w-4 h-4" /> :

                    <Eye className="w-4 h-4" />}

                  </button>
                </div>

                <AnimatePresence>
                  {errors.confirm &&
                  <motion.div
                  id="confirm-error"
                  role="alert"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex items-center gap-1.5 mt-1 ml-1 text-red-500">

                      <AlertCircle className="w-3 h-3 shrink-0" />
                      <span className="text-[10px] font-bold">
                        {errors.confirm}
                      </span>
                    </motion.div>}

                </AnimatePresence>
              </div>

              <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              disabled={loading}
              type="submit"
              className="w-full py-2 bg-brand text-white font-black rounded-xl transition-all duration-300 shadow-[0_4px_14px_rgba(2,132,199,0.3)] hover:shadow-[0_6px_20px_rgba(2,132,199,0.4)] flex items-center justify-center gap-3 hover:bg-brand disabled:opacity-70 disabled:cursor-not-allowed group mt-2 overflow-hidden relative">

                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:animate-[shimmer_1.5s_infinite]" />
                {loading ?
                <span className="text-xs uppercase tracking-widest">
                    Updating…
                  </span> :

                <>
                    <span className="uppercase tracking-widest text-xs relative z-10">
                      Update Password
                    </span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform relative z-10" />
                  </>}

              </motion.button>
              {notice && <p role="alert" className="text-sm text-red-600">{notice}</p>}
            </form>
            <Link to="/forgot-password" className="block text-center text-brand text-sm mt-3">Request a new code</Link>

            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col items-center">
              <Link
              to="/login"
              className="inline-flex items-center gap-2 text-text-muted hover:text-text-secondary font-black text-[9px] uppercase tracking-[0.4em] transition-colors group">

                <ChevronLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                Back to Login
              </Link>
            </div>
          </motion.div>
        </div>
      </div>
    </div>);

};

export default ResetPassword;
