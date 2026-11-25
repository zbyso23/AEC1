use std::{fs::File,io::{self,Write},env};
use aec_core::Decoder;
fn run()->io::Result<()>{let a:Vec<String>=env::args().collect();if a.len()!=3&&a.len()!=5{return Err(io::Error::new(io::ErrorKind::InvalidInput,"aec-core info FILE | frame FILE SAMPLE OUTPUT"));}let mut d=Decoder::open(File::open(&a[2])?)?;match a[1].as_str(){"info" if a.len()==3=>println!("{:?}",d.meta()),"frame" if a.len()==5=>{let s=a[3].parse().map_err(|_|io::Error::new(io::ErrorKind::InvalidInput,"sample"))?;File::create(&a[4])?.write_all(d.frame(s)?)?;},_=>return Err(io::Error::new(io::ErrorKind::InvalidInput,"command"))};Ok(())}
fn main(){if let Err(e)=run(){eprintln!("{e}");std::process::exit(1);}}
