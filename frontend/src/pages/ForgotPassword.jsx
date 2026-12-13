                Enter your registered email address. If eligible, you’ll receive a six-digit code valid for 15 minutes.
              </p>
            </div>

            <form className="space-y-4" onSubmit={handleSubmit} noValidate>
              <div className="space-y-1">
                <label
                htmlFor="forgot-email"
                className="text-[10px] font-black text-text-muted uppercase tracking-widest ml-1">

                  Email Address
                </label>
                <div className="relative group">
                  <Mail
                  className={`absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors ${
                  error ?
                  "text-red-500" :
                  "text-text-muted group-focus-within:text-brand-500"
                  }`} />

                  <input
                  id="forgot-email" disabled={loading}
                  type="email"
                  placeholder="email@example.com"
                  value={email}
                  onChange={handleChange}
                  autoComplete="email"
                  aria-describedby={error ? "forgot-email-error" : undefined}
                  aria-invalid={!!error}
                  className={`w-full pl-11 pr-4 py-2 bg-slate-50 border ${
                  error ?
                  "border-red-300 focus:border-red-400 focus:ring-red-400/20" :
                  "border-slate-200 focus:border-brand-500 focus:ring-brand-500/20"
                  } rounded-2xl text-text-primary font-bold outline-none focus:bg-white focus:ring-4 transition-all text-sm placeholder:text-text-muted shadow-sm`} />

                </div>

                <AnimatePresence>
                  {error &&
                  <motion.div
                  id="forgot-email-error"
                  role="alert"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex items-center gap-1.5 mt-1 ml-1 text-red-500">

                      <AlertCircle className="w-3 h-3 shrink-0" />
                      <span className="text-[10px] font-bold">{error}</span>
                    </motion.div>}

                </AnimatePresence>
              </div>

              <button
              type="submit"
              disabled={loading}
              className="w-full py-2 bg-brand text-white font-black rounded-xl transition-all duration-300 shadow-[0_4px_14px_rgba(2,132,199,0.3)] hover:shadow-[0_6px_20px_rgba(2,132,199,0.4)] flex items-center justify-center gap-3 hover:bg-brand disabled:opacity-70 disabled:cursor-not-allowed mt-2 relative overflow-hidden group">

                {loading ?
                <span className="text-xs uppercase tracking-widest">
                    Sending…
                  </span> :

                <>
                    <span className="uppercase tracking-widest text-xs">
                      Send reset code
                    </span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </>}

              </button>
            </form>
            <Link className="block text-center text-sm text-brand mt-3" to="/reset-password">Already have a code?</Link>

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

export default ForgotPassword;
