// 忆库 —— 昼夜开关 + 标签筛选。没有构建步骤,浏览器直接跑。

(function () {
  'use strict'

  // ---------- 昼夜 ----------

  var root = document.documentElement
  var KEY = 'yiku-theme'

  function current() {
    if (root.dataset.theme) return root.dataset.theme
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }

  function paintLabels() {
    // 按钮上写的是「点下去会变成什么」
    var next = current() === 'dark' ? '昼' : '夜'
    document.querySelectorAll('[data-theme-label]').forEach(function (el) {
      el.textContent = next
    })
  }

  document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = current() === 'dark' ? 'light' : 'dark'
      root.dataset.theme = next
      try {
        localStorage.setItem(KEY, next)
      } catch (e) {}
      paintLabels()
    })
  })

  paintLabels()

  // 没手动选过的话,跟随系统
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
    var saved = null
    try {
      saved = localStorage.getItem(KEY)
    } catch (e) {}
    if (!saved) paintLabels()
  })

  // ---------- 标签筛选 ----------

  var filters = document.querySelectorAll('[data-filter]')
  var entries = document.querySelectorAll('.entry')
  var noMatch = document.querySelector('.no-match')
  if (!filters.length) return

  filters.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var tag = btn.dataset.filter

      filters.forEach(function (b) {
        b.classList.toggle('is-on', b === btn)
      })

      var shown = 0
      entries.forEach(function (entry) {
        var tags = (entry.dataset.tags || '').split('|')
        var hit = !tag || tags.indexOf(tag) !== -1
        entry.hidden = !hit
        if (hit) shown++
      })

      if (noMatch) noMatch.hidden = shown !== 0
    })
  })
})()
