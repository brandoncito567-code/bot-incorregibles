const fs = require('fs');
const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits
} = require('discord.js');

const TOKEN = process.env.DISCORD_TOKEN;

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent
  ]
});

const salasTemporales = new Set();

function esAltoMando(member) {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  return member.roles.cache.some(r => r.name.includes('Líder') || r.name.includes('Sublíder'));
}

client.once('clientReady', async () => {
  console.log(`✅ Bot Incorregibles en línea como ${client.user.tag}`);
  const guild = client.guilds.cache.find(g => g.name.toLowerCase().includes('incorregibles')) || client.guilds.cache.first();
  if (!guild) return;
  await guild.channels.fetch();

  // Publicar y fijar el cartel de Tickets en #roles-y-rangos si no existe
  const rolesChannel = guild.channels.cache.find(c => c.name.includes('roles-y-rangos'));
  if (rolesChannel) {
    const msgs = await rolesChannel.messages.fetch({ limit: 15 });
    const yaExiste = msgs.find(m => m.author.id === client.user.id && m.embeds[0]?.title?.includes('CENTRO DE ATENCIÓN Y TICKETS'));
    if (!yaExiste) {
      const embedTicket = new EmbedBuilder()
        .setColor(0xD4AF37)
        .setTitle('📩 CENTRO DE ATENCIÓN Y TICKETS — ALTO MANDO')
        .setDescription(
          'Este canal es nuestro punto directo y confidencial con la directiva de **👑 INCORREGIBLES 👑**.\n\n' +
          '**¿Para qué usar este botón?**\n' +
          '• 🎯 **Solicitar Especialidad o Turno** (`Tirador`, `Conductor`, `Negociador`, `Turno Día/Noche`).\n' +
          '• 📈 **Revisión de Ascenso** enviando tus capturas de asistencia.\n' +
          '• 🛡️ **Reportes Internos o Quejas** de forma totalmente privada.\n' +
          '• 🤝 **Asuntos de Reclutamiento** o dudas con el Alto Mando.\n\n' +
          '🔒 *Al presionar el botón de abajo, se abrirá un canal privado visible únicamente para ti, el Líder y los Sublíderes.*'
        )
        .setFooter({ text: '👑 INCORREGIBLES 👑 • Sistema de Tickets Privados' });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('abrir_ticket')
          .setLabel('📩 Abrir Ticket Privado')
          .setStyle(ButtonStyle.Primary)
      );

      const m = await rolesChannel.send({ embeds: [embedTicket], components: [row] });
      await m.pin();
      console.log('✅ Cartel oficial de Tickets publicado y fijado en #roles-y-rangos');
    }
  }
});

// Interacciones de Botones (Abrir y Cerrar Ticket)
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isButton()) return;

  if (interaction.customId === 'abrir_ticket') {
    await interaction.deferReply({ ephemeral: true });
    const guild = interaction.guild;
    await guild.roles.fetch();
    await guild.channels.fetch();

    const nombreCanal = `ticket-${interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    const existente = guild.channels.cache.find(c => c.name === nombreCanal);
    if (existente) {
      return interaction.editReply(`⚠️ Ya tienes un ticket abierto en <#${existente.id}>.`);
    }

    const rolLider = guild.roles.cache.find(r => r.name.includes('Líder') && !r.name.includes('Sublíder'));
    const rolSublider = guild.roles.cache.find(r => r.name.includes('Sublíder'));
    const catAltoMando = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name.includes('ALTO MANDO'));

    const permisos = [
      { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.ReadMessageHistory] },
      { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels] }
    ];
    if (rolLider) permisos.push({ id: rolLider.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] });
    if (rolSublider) permisos.push({ id: rolSublider.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] });

    const ticketCh = await guild.channels.create({
      name: nombreCanal,
      type: ChannelType.GuildText,
      parent: catAltoMando ? catAltoMando.id : null,
      permissionOverwrites: permisos
    });

    const embedBienvenidaTicket = new EmbedBuilder()
      .setColor(0xD4AF37)
      .setTitle('🎫 TICKET PRIVADO ABIERTO')
      .setDescription(`Hola ${interaction.user}, este canal es confidencial con el **Alto Mando**.\n\nEscribe aquí tu solicitud (especialidad deseada, turno, reporte o consulta) y adjunta capturas si es necesario.\n\n*Cuando finalice la atención, el Alto Mando o tú pueden cerrar este ticket con el botón de abajo.*`)
      .setTimestamp();

    const rowCerrar = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('cerrar_ticket')
        .setLabel('🔒 Cerrar y Eliminar Ticket')
        .setStyle(ButtonStyle.Danger)
    );

    await ticketCh.send({ content: `${interaction.user} ${rolLider ? `<@&${rolLider.id}>` : ''} ${rolSublider ? `<@&${rolSublider.id}>` : ''}`, embeds: [embedBienvenidaTicket], components: [rowCerrar] });
    await interaction.editReply(`✅ Tu canal privado fue creado: <#${ticketCh.id}>`);
  }

  if (interaction.customId === 'cerrar_ticket') {
    await interaction.reply('🔒 Cerrando y eliminando este ticket en 3 segundos...');
    setTimeout(() => interaction.channel.delete().catch(() => {}), 3000);
  }
});

// Comandos rápidos (!) para Alto Mando dentro de Discord
client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild || !message.content.startsWith('!')) return;
  if (!esAltoMando(message.member)) return;

  const args = message.content.slice(1).trim().split(/\s+/);
  const cmd = args.shift().toLowerCase();

  // !operativo Hora | Actividad | Punto | Vestimenta (opcional: | minutos_recordatorio)
  // Ejemplo: !operativo 21:00 | Robo Banco | Punto Norte | Ropa Negra | 60
  if (cmd === 'operativo') {
    const raw = message.content.slice('!operativo'.length).trim();
    const partes = raw.split('|').map(p => p.trim());
    if (partes.length < 3) {
      return message.reply('⚠️ Uso: `!operativo Hora | Actividad | Punto | Vestimenta | MinutosParaRecordatorio (opcional)`\nEjemplo: `!operativo 21:00 | Patrullaje | Base | Ropa Negra | 45`');
    }
    const [hora, actividad, punto, vestimenta = 'Equipo táctico estándar', minsStr] = partes;
    const anuncios = message.guild.channels.cache.find(c => c.name.includes('anuncios'));
    if (!anuncios) return;

    const embed = new EmbedBuilder()
      .setColor(0xD4AF37)
      .setTitle(`🚨 CONVOCATORIA OFICIAL: ${actividad.toUpperCase()}`)
      .addFields(
        { name: '⏰ Hora', value: hora, inline: true },
        { name: '📍 Punto de Reunión', value: punto, inline: true },
        { name: '🧥 Vestimenta / Equipo', value: vestimenta, inline: false }
      )
      .setFooter({ text: 'Reacciona con ✅ para confirmar asistencia (recibirás aviso 15 min antes)' })
      .setTimestamp();

    const msgAnuncio = await anuncios.send({ content: '@everyone', embeds: [embed] });
    await msgAnuncio.react('✅');
    await msgAnuncio.react('❌');
    await message.reply(`✅ Operativo publicado en <#${anuncios.id}>.`);

    // Programar recordatorio automático 15 minutos antes si se indicó tiempo en minutos
    const minsTotal = parseInt(minsStr, 10);
    if (!isNaN(minsTotal) && minsTotal > 15) {
      const esperaMs = (minsTotal - 15) * 60 * 1000;
      message.channel.send(`⏳ Recordatorio automático programado: avisaré en **${minsTotal - 15} minutos** (15 min antes del operativo) a los que reaccionen con ✅.`);
      setTimeout(async () => {
        try {
          const msgActualizado = await anuncios.messages.fetch(msgAnuncio.id);
          const reaccionCheck = msgActualizado.reactions.cache.get('✅');
          let menciones = '@everyone';
          if (reaccionCheck) {
            const users = await reaccionCheck.users.fetch();
            const confirmados = users.filter(u => !u.bot).map(u => `<@${u.id}>`);
            if (confirmados.length > 0) menciones = confirmados.join(' ');
          }
          await anuncios.send(`⏰ **¡ALERTA DE OPERATIVO EN 15 MINUTOS!** (${actividad} — Punto: ${punto})\nEntren ya a **🔊 Sala de espera - Incorregibles** listos con sus macros y equipo:\n${menciones}`);
        } catch (err) { console.error(err); }
      }, esperaMs);
    }
  }

  // !ascender @usuario Rango (Ej: !ascender @Juan Veterano)
  if (cmd === 'ascender') {
    const miembro = message.mentions.members.first();
    const rangoBuscado = args.slice(1).join(' ');
    if (!miembro || !rangoBuscado) {
      return message.reply('⚠️ Uso: `!ascender @usuario NombreDelRango` (Ej: `!ascender @Juan Veterano`)');
    }

    await message.guild.roles.fetch();
    const rolDestino = message.guild.roles.cache.find(r => r.name.toLowerCase().includes(rangoBuscado.toLowerCase()));
    if (!rolDestino) return message.reply(`❌ No encontré ningún rol llamado "${rangoBuscado}".`);

    const rangosJerarquia = ['Sublíder', 'Intermediario', 'Guerrillero', 'Asociado', 'Recluta'];
    if (rangosJerarquia.some(rj => rolDestino.name.includes(rj))) {
      for (const rName of rangosJerarquia) {
        const rOld = message.guild.roles.cache.find(r => r.name.includes(rName));
        if (rOld && miembro.roles.cache.has(rOld.id)) await miembro.roles.remove(rOld);
      }
    }

    await miembro.roles.add(rolDestino);
    await message.reply(`✅ ${miembro} ha recibido el rol **${rolDestino.name}**.`);

    const anuncios = message.guild.channels.cache.find(c => c.name.includes('anuncios'));
    if (anuncios && rangosJerarquia.some(rj => rolDestino.name.includes(rj))) {
      const embedAsc = new EmbedBuilder()
        .setColor(0xD4AF37)
        .setTitle('🎖️ ASCENSO OFICIAL EN INCORREGIBLES')
        .setDescription(`Felicitaciones a ${miembro} por su ascenso al rango **${rolDestino.name}** por disciplina y compromiso en operativo.`)
        .setTimestamp();
      await anuncios.send({ embeds: [embedAsc] });
    }
  }

  // !limpiar 20
  if (cmd === 'limpiar') {
    const cantidad = Math.min(parseInt(args[0], 10) || 10, 99);
    await message.channel.bulkDelete(cantidad + 1, true);
    const aviso = await message.channel.send(`🧹 Se eliminaron **${cantidad}** mensajes.`);
    setTimeout(() => aviso.delete().catch(() => {}), 3000);
  }
});

// Bienvenida automática + Rol Recluta
client.on('guildMemberAdd', async (member) => {
  try {
    const rolRecluta = member.guild.roles.cache.find(r => r.name.includes('Recluta'));
    if (rolRecluta) await member.roles.add(rolRecluta);

    const general = member.guild.channels.cache.find(c => c.name.includes('general'));
    if (general) {
      const embed = new EmbedBuilder()
        .setColor(0xD4AF37)
        .setTitle('👑 NUEVO INTEGRANTE EN INCORREGIBLES')
        .setDescription(`Bienvenido a la familia, ${member}.\n\n• Se te ha asignado el rango inicial **🔰 | Recluta**.\n• Revisa las reglas en <#${member.guild.channels.cache.find(c => c.name.includes('reglas'))?.id || ''}>.\n• Abre un ticket privado con el Alto Mando en <#${member.guild.channels.cache.find(c => c.name.includes('roles-y-rangos'))?.id || ''}> para solicitar tu especialidad y turno.`)
        .setThumbnail(member.user.displayAvatarURL())
        .setTimestamp();
      await general.send({ content: `${member}`, embeds: [embed] });
    }

    const logCh = member.guild.channels.cache.find(c => c.name.includes('registro-auditoria'));
    if (logCh) await logCh.send(`📥 **Entrada:** ${member.user.tag} (<@${member.id}>) entró al servidor.`);
  } catch (e) { console.error(e); }
});

// Log de salida
client.on('guildMemberRemove', async (member) => {
  const logCh = member.guild.channels.cache.find(c => c.name.includes('registro-auditoria'));
  if (logCh) await logCh.send(`📤 **Salida:** ${member.user.tag} abandonó el servidor.`);
});

// Log de mensajes eliminados
client.on('messageDelete', async (message) => {
  if (!message.guild || message.author?.bot) return;
  const logCh = message.guild.channels.cache.find(c => c.name.includes('registro-auditoria'));
  if (logCh) {
    await logCh.send(`🗑️ **Mensaje borrado** en <#${message.channel.id}> de **${message.author?.tag || 'Desconocido'}**:\n> ${message.content || '[Archivo/Embed]'}`);
  }
});

// Salas de voz dinámicas de escuadra
client.on('voiceStateUpdate', async (oldState, newState) => {
  try {
    if (newState.channel && newState.channel.name.includes('Crear Escuadra')) {
      const guild = newState.guild;
      const sala = await guild.channels.create({
        name: `🔊 Escuadra • ${newState.member.displayName}`,
        type: ChannelType.GuildVoice,
        parent: newState.channel.parentId
      });
      salasTemporales.add(sala.id);
      await newState.member.voice.setChannel(sala);
    }

    if (oldState.channel && salasTemporales.has(oldState.channel.id) && oldState.channel.members.size === 0) {
      salasTemporales.delete(oldState.channel.id);
      await oldState.channel.delete();
    }
  } catch (e) { console.error(e); }
});

client.login(TOKEN);
