import { defineConfig } from 'vitepress'

export default defineConfig({
  base: '/stanford-cs329z/',
  lang: 'zh-CN',
  title: 'Stanford CS329Z',
  description: 'Stanford CS329Z: Engineering AI Agents (Fall 2026) — 完整中文精编课程书稿',
  cleanUrls: true,
  lastUpdated: false,
  ignoreDeadLinks: [/stanford-cs329z\.pdf$/],

  head: [
    ['meta', { name: 'theme-color', content: '#8C1515' }]
  ],

  markdown: {
    math: true,
    lineNumbers: false
  },

  themeConfig: {
    siteTitle: 'CS329Z · Engineering AI Agents',

    nav: [
      { text: '首页', link: '/' },
      { text: '开始阅读', link: '/01-introduction-what-are-agentic-systems' },
      { text: '全书目录', link: '/README' },
      { text: '下载整书 PDF', link: '/stanford-cs329z/stanford-cs329z.pdf', target: '_blank' },
      { text: '课程官网', link: 'https://cs329z.stanford.edu/' }
    ],

    sidebar: [
      {
        text: '一、基础构件（L01–L04）',
        collapsed: false,
        items: [
          { text: '01 · 导论：什么是智能体系统', link: '/01-introduction-what-are-agentic-systems' },
          { text: '02 · 面向构建者的 LLM', link: '/02-llms-for-builders' },
          { text: '03 · 检索增强生成（RAG）', link: '/03-retrieval-augmented-generation' },
          { text: '04 · 工具使用与函数调用', link: '/04-tool-use-and-function-calling' }
        ]
      },
      {
        text: '二、架构、记忆与优化（L05–L09）',
        collapsed: false,
        items: [
          { text: '05 · 智能体框架与编排', link: '/05-frameworks-and-orchestration' },
          { text: '06 · 设计模式与脚手架', link: '/06-agent-design-patterns-and-scaffolds' },
          { text: '07 · 智能体记忆架构', link: '/07-agent-memory-architectures' },
          { text: '08 · 多智能体系统', link: '/08-multi-agent-systems' },
          { text: '09 · 智能体优化（Prompt vs. Weights）', link: '/09-optimization' }
        ]
      },
      {
        text: '三、数据与评测体系（L10–L16）',
        collapsed: false,
        items: [
          { text: '10 · 客座讲座：Terminal-Bench', link: '/10-guest-lecture-terminal-bench' },
          { text: '11 · 智能体需要什么数据', link: '/11-what-data-do-agents-need' },
          { text: '12 · 数据筛选与质量控制', link: '/12-data-selection-and-quality' },
          { text: '13 · 评测基础与基准设计', link: '/13-evaluation-fundamentals-and-benchmark-design' },
          { text: '14 · 炉边对话：吴恩达（Andrew Ng）', link: '/14-fireside-chat-with-andrew-ng' },
          { text: '15 · LLM-as-a-Judge 与评测基建', link: '/15-llm-as-judge-and-evaluation-infrastructure' },
          { text: '16 · 客座讲座：SWE-bench', link: '/16-guest-lecture-swe-bench' }
        ]
      },
      {
        text: '四、安全与前沿智能体（L17–L19）',
        collapsed: false,
        items: [
          { text: '17 · 智能体安全与护栏', link: '/17-agent-safety-and-guardrails' },
          { text: '18 · 编程与软件工程智能体', link: '/18-coding-and-software-agents' },
          { text: '19 · 主动智能体（Proactive Agents）', link: '/19-proactive-agents' }
        ]
      }
    ],

    outline: {
      level: [2, 3],
      label: '本讲目录'
    },

    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '搜索课程内容',
            buttonAriaLabel: '搜索课程内容'
          },
          modal: {
            noResultsText: '未找到相关内容',
            resetButtonTitle: '清除查询条件',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭'
            }
          }
        }
      }
    },

    docFooter: {
      prev: '上一讲',
      next: '下一讲'
    },

    darkModeSwitchLabel: '外观',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    sidebarMenuLabel: '课程目录',
    returnToTopLabel: '回到顶部',

    socialLinks: [
      { icon: 'github', link: 'https://github.com/teyvate/stanford-cs329z' }
    ],

    footer: {
      message: '基于 Stanford CS329Z (Fall 2026) 公开课程视频与幻灯片精编',
      copyright: '仅供学习交流 · 原始课程版权归 Stanford University 所有'
    }
  }
})
