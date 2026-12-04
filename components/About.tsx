import { Activity, ArrowUpRight, BarChart3, BookOpen, Info, CodeXml, Compass, Dumbbell, Github, Instagram, Mail, Target, Utensils } from 'lucide-react';
import type { Language } from '../types';
import styles from './About.module.css';

const copy = {
    tr: {
        title: 'Uygulama Hakkında',
        intro: 'Kendini keşfetmek, potansiyelini ortaya çıkarmak ve sınırlarını aşmak senin yolculuğun. Ryven ise bu yolculukta sana eşlik etmek için var.',
        overview: 'Ryven Nedir?',
        overviewText: 'Fiziksel gelişimini daha bilinçli, planlı ve sürdürülebilir hale getirmek için tasarlanmış kişisel gelişim ve fitness platformu.',
        training: ['Antrenman', 'Gücünü geliştir.'],
        nutrition: ['Beslenme', 'Bilinçli beslen.'],
        progress: ['Gelişim', 'İlerlemeni keşfet.'],
        posture: ['Postür', 'Daha iyi hisset.'],
        story: 'Nasıl Başladı?',
        storyIntro: 'Her şey kendimi düzene sokmak, ertelediğim işleri geride bırakmak ve gelişimimi daha iyi takip etmek istememle başladı.',
        storyQuote: '“Neden yalnızca kendim için değil, benimle aynı sorunları yaşayan herkes için bir şeyler yapmayayım?”',
        storyOutro: 'Küçük bir kişisel proje olarak başlayan Ryven, bu düşünceyle bugün olduğu platforma dönüştü. Ve bu hikâye henüz bitmedi.',
        mission: 'Misyonumuz',
        missionText: 'İnsanların kendi potansiyellerini keşfetmelerine, disiplin kazanmalarına ve kendilerinin daha iyi bir versiyonuna ulaşmalarına yardımcı olmak.',
        missionQuote: 'Başkalarından daha iyi olmak için değil, dünkü kendinden daha iyi olmak için.',
        developer: 'Geliştiriciden',
        developerText: "Ryven'in tasarımından kodlamasına kadar tüm geliştirme süreçlerini tek başıma yürütüyorum. Her gün öğreniyor, geliştiriyor ve daha iyi bir deneyim sunmak için çalışıyorum.",
        developerOutro: "Umarım bir gün geriye dönüp baktığında Ryven'in gelişimine küçük de olsa bir katkısı olduğunu hissedersin.",
        signoff: 'İyi antrenmanlar. Yeeaah Buddy! 💪',
        signature: 'Yusuf Kahraman imzası',
        logo: 'Ryven logosu',
        contact: 'İletişim & Geri Bildirim',
        email: 'E-posta',
        ecosystem: 'Wupard Ekosistemi',
        ecosystemText: 'Ryven, Wupard ekosisteminin bağımsız projelerinden biridir.',
        hub: 'Tüm projeleri keşfet.',
    },
    en: {
        title: 'About App',
        intro: 'Discovering yourself, unlocking your potential, and pushing past your limits is your journey. Ryven is here to join you along the way.',
        overview: 'What Is Ryven?',
        overviewText: 'A personal development and fitness platform designed to help you approach physical progress with more awareness, planning, and consistency.',
        training: ['Training', 'Build your strength.'],
        nutrition: ['Nutrition', 'Eat mindfully.'],
        progress: ['Progress', 'Discover your progress.'],
        posture: ['Posture', 'Feel better.'],
        story: 'How Did It Start?',
        storyIntro: 'It all started with wanting to get organized, stop putting things off, and better track my progress.',
        storyQuote: '“Why not build something for everyone facing the same challenges I do?”',
        storyOutro: 'Ryven began as a small personal project. That idea grew into the platform it is today, and the story is still unfolding.',
        mission: 'Our Mission',
        missionText: 'To help people discover their potential, build discipline, and become a better version of themselves.',
        missionQuote: 'Aim to be better than you were yesterday instead of comparing yourself to others.',
        developer: 'From the Developer',
        developerText: 'I handle every part of Ryven’s development, from design to code. Every day, I learn, build, and work to make the experience better.',
        developerOutro: 'I hope that someday, when you look back, you feel that Ryven played even a small part in your growth.',
        signoff: 'Enjoy your training. Yeeaah Buddy! 💪',
        signature: 'Yusuf Kahraman’s signature',
        logo: 'Ryven logo',
        contact: 'Contact & Feedback',
        email: 'Email',
        ecosystem: 'Wupard Ecosystem',
        ecosystemText: 'Ryven is one of the independent projects in the Wupard ecosystem.',
        hub: 'Discover all projects.',
    },
};

const features = [
    ['training', Dumbbell],
    ['nutrition', Utensils],
    ['progress', BarChart3],
    ['posture', Activity],
] as const;

export function About({ language }: { language: Language }) {
    const text = copy[language];
    const contacts = [
        { label: text.email, detail: 'wupard@gmail.com', href: 'mailto:wupard@gmail.com', Icon: Mail },
        { label: 'Instagram', detail: '@yusufxkahraman', href: 'https://instagram.com/yusufxkahraman', Icon: Instagram },
        { label: 'GitHub', detail: 'Wupard / Ryven', href: 'https://github.com/Wupard/Ryven', Icon: Github },
    ];

    return (
        <section className={styles.about} lang={language} aria-labelledby="about-heading">
            <header className={styles.heading}>
                <h1 id="about-heading">{text.title}</h1>
                <Info className={styles.icon} aria-hidden="true" />
            </header>

            <section className={`${styles.card} ${styles.hero}`}>
                <span className={styles.logo} role="img" aria-label={text.logo} style={{ maskImage: `url(${import.meta.env.BASE_URL}ryven-mark.png)`, WebkitMaskImage: `url(${import.meta.env.BASE_URL}ryven-mark.png)` }} />
                <div className={styles.brand}>RYVEN</div>
                <small className={styles.eyebrow} lang="en">FITNESS &amp; PERSONAL DEVELOPMENT</small>
                <div className={styles.rule} aria-hidden="true" />
                <h2 className={styles.slogan} lang="tr">Başarı, kendini bulmakla başlar.</h2>
                <p>{text.intro}</p>
            </section>

            <section className={styles.card}>
                <h2 className={styles.sectionTitle}><Compass className={styles.icon} aria-hidden="true" />{text.overview}</h2>
                <p>{text.overviewText}</p>
                <div className={styles.features}>
                    {features.map(([key, Icon]) => (
                        <div className={styles.feature} key={key}>
                            <Icon className={styles.icon} aria-hidden="true" />
                            <strong>{text[key][0]}</strong>
                            <small>{text[key][1]}</small>
                        </div>
                    ))}
                </div>
            </section>

            <section className={styles.card}>
                <h2 className={styles.sectionTitle}><BookOpen className={styles.icon} aria-hidden="true" />{text.story}</h2>
                <p>{text.storyIntro}</p>
                <blockquote>{text.storyQuote}</blockquote>
                <p>{text.storyOutro}</p>
            </section>

            <section className={styles.card}>
                <h2 className={styles.sectionTitle}><Target className={styles.icon} aria-hidden="true" />{text.mission}</h2>
                <p>{text.missionText}</p>
                <div className={styles.quote}>{text.missionQuote}</div>
            </section>

            <section className={styles.card}>
                <h2 className={styles.sectionTitle}><CodeXml className={styles.icon} aria-hidden="true" />{text.developer}</h2>
                <p>{text.developerText}</p>
                <p>{text.developerOutro}</p>
                <strong className={styles.accent}>{text.signoff}</strong>
                <hr />
                <div className={styles.profile}>
                    <span className={styles.avatar} aria-hidden="true">YK</span>
                    <div><strong>Yusuf Kahraman</strong><small lang="en">Founder &amp; Developer</small></div>
                </div>
                <img className={styles.signature} src={`${import.meta.env.BASE_URL}signature-dark-final.png`}
                    width={889} height={280} alt={text.signature} loading="lazy" decoding="async" />
            </section>

            <section className={styles.card}>
                <h2>{text.contact}</h2>
                {contacts.map(({ label, detail, href, Icon }, index) => (
                    <div className={styles.contact} key={href}>
                        {index > 0 && <hr />}
                        <a className={styles.link} href={href}>
                            <Icon className={styles.icon} aria-hidden="true" />
                            <div><strong>{label}</strong><small>{detail}</small></div>
                            <ArrowUpRight className={`${styles.icon} ${styles.arrow}`} aria-hidden="true" />
                        </a>
                    </div>
                ))}
            </section>

            <section className={styles.card}>
                <h2>{text.ecosystem}</h2>
                <p>{text.ecosystemText}</p>
                <a className={styles.link} href="https://wupard.xyz">
                    <span className={styles.avatar} aria-hidden="true">W</span>
                    <div><strong>Wupard Hub</strong><small>{text.hub}</small></div>
                    <ArrowUpRight className={`${styles.icon} ${styles.arrow}`} aria-hidden="true" />
                </a>
            </section>

            <footer className={styles.footer} lang="en">
                <i className={styles.accent}>Success begins with finding yourself.</i>
                <small>Designed &amp; Developed by Wupard</small>
                <small>© 2026 Ryven. All rights reserved.</small>
            </footer>
        </section>
    );
}
